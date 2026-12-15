import { readFile } from 'node:fs/promises'
import { setMaxListeners } from 'node:events'
import { isDeepStrictEqual } from 'node:util'
import { createFareClients } from './lib/firebase-fare-clients.mjs'
import { categoryForFare, validatePublishedFerryFares } from './lib/published-fare-validation.mjs'
import { prepareOkiKisenNovember } from './lib/prepare-oki-kisen-20261101.mjs'

// 既定は読み取り専用の確認。--execute で開発環境だけを更新する。
const args = process.argv.slice(2)
if (args.some(arg => !['--execute', '--gcloud-user-auth'].includes(arg))) throw new Error('引数が不正です')
const execute = args.includes('--execute')
const useGcloudAuth = args.includes('--gcloud-user-auth')
const projectId = 'oki-ferryguide-dev'
const bucketName = 'oki-ferryguide-dev.firebasestorage.app'
const objectName = 'data/fare-master.json'
const versionId = 'oki-kisen-ferry-20261101'
const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/data%2Ffare-master.json?alt=media`
const june = JSON.parse(await readFile(new URL('../../src/data/okiKisenFares20260601.json', import.meta.url), 'utf8'))
const november = JSON.parse(await readFile(new URL('../../src/data/okiKisenFares20261101.json', import.meta.url), 'utf8'))

// Firestoreの20件取得時にSDK内部のストリームへ追加されるリスナーを許容する。
setMaxListeners(50)
const { bucket, db } = await createFareClients({ projectId, bucketName, useGcloudAuth })
const file = bucket.file(objectName)
const [metadata] = await file.getMetadata()
const generation = Number(metadata.generation)
if (!Number.isSafeInteger(generation)) throw new Error('Storage generation が不正です')
const [body] = await bucket.file(objectName, { generation }).download()
const data = JSON.parse(body.toString('utf8'))
const { candidate, version, fares, sourceVersionId, fingerprint } = prepareOkiKisenNovember(data, june, november, versionId)
const [oldVersion, oldFares, newVersion, newFares] = await Promise.all([
  db.collection('fareVersions').doc(sourceVersionId).get(),
  db.collection('fares').where('versionId', '==', sourceVersionId).get(),
  db.collection('fareVersions').doc(versionId).get(),
  db.collection('fares').where('versionId', '==', versionId).get()
])
if (!oldVersion.exists || oldVersion.data().effectiveFrom !== june.effectiveFrom || oldVersion.data().vesselType !== 'ferry') {
  throw new Error('Firestoreの現行フェリー版を確認できません')
}
const oldValidation = validatePublishedFerryFares(oldFares.docs.map(doc => doc.data()), june, 'Firestore現行版')
if (oldValidation.errors.length) throw new Error(oldValidation.errors.join('\n'))
if (newVersion.exists || !newFares.empty) throw new Error('Firestoreに11月版が既に存在します')
process.stdout.write(`mode=${execute ? 'execute' : 'dry-run'} project=${projectId} generation=${generation} routes=${fares.length} fingerprint=${fingerprint}\n`)
if (!execute) process.exit(0)

const backupName = `backups/fare-master-dev-before-20261101-${Date.now()}.json`
await bucket.file(backupName).save(body, {
  metadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
  preconditionOpts: { ifGenerationMatch: 0 }
})
process.stdout.write(`backup=gs://${bucketName}/${backupName}\n`)
const versionRef = db.collection('fareVersions').doc(versionId)
const fareRefs = fares.map(fare => db.collection('fares').doc(`fare-${versionId}-${fare.route}`))
const now = new Date().toISOString()
const batch = db.batch()
batch.create(versionRef, {
  vesselType: 'ferry', name: november.name, description: version.description,
  effectiveFrom: november.effectiveFrom, sourceUrl: november.sourceUrl, createdAt: now, updatedAt: now
})
fares.forEach((fare, index) => batch.create(fareRefs[index], {
  ...fare, categoryId: categoryForFare(fare), versionId, publishedBy: 'code-managed-fare-20261101', publishedAt: now
}))
const writes = await batch.commit()
try {
  await file.save(`${JSON.stringify(candidate, null, 2)}\n`, {
    metadata: {
      contentType: metadata.contentType ?? 'application/json',
      cacheControl: metadata.cacheControl ?? 'public, max-age=3600',
      metadata: metadata.metadata
    },
    preconditionOpts: { ifGenerationMatch: generation }
  })
} catch (error) {
  const rollback = db.batch()
  ;[versionRef, ...fareRefs].forEach((ref, index) => rollback.delete(ref, { lastUpdateTime: writes[index].writeTime }))
  try {
    await rollback.commit()
  } catch (rollbackError) {
    throw new Error(`Storage公開失敗後のFirestore復元にも失敗しました: ${rollbackError.message}`, { cause: error })
  }
  throw new Error(`Storage公開失敗のため今回のFirestore登録を取り消しました: ${error.message}`)
}

const [[verifiedBody], verifiedVersion, verifiedFares] = await Promise.all([
  file.download(), versionRef.get(), db.collection('fares').where('versionId', '==', versionId).get()
])
const verified = JSON.parse(verifiedBody.toString('utf8'))
const verifiedValidation = validatePublishedFerryFares(verifiedFares.docs.map(doc => doc.data()), november, 'Firestore公開後')
if (!isDeepStrictEqual(verified, candidate) || !verifiedVersion.exists || verifiedValidation.errors.length) {
  throw new Error(`開発環境の書き込み後検証に失敗しました: ${verifiedValidation.errors.join('; ')}`)
}
const publicResponse = await fetch(`${publicUrl}&verify=${Date.now()}`, { cache: 'no-store' })
if (!publicResponse.ok || !isDeepStrictEqual(await publicResponse.json(), candidate)) {
  throw new Error('開発環境の公開URLの書き込み後検証に失敗しました')
}
process.stdout.write('verified=ok\n')
