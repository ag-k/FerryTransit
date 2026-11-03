import { readFile, writeFile } from 'node:fs/promises'
import { setMaxListeners } from 'node:events'
import { isDeepStrictEqual } from 'node:util'
import { reconcileOkiKisenFerry } from './lib/reconcile-oki-kisen-20261101.mjs'
import { validatePublishedFerryFares } from './lib/published-fare-validation.mjs'
import { createFareClients } from './lib/firebase-fare-clients.mjs'

// 読み取り専用の事前確認: --check-backend [--gcloud-user-auth]
// 本番修復: --execute [--gcloud-user-auth]。変更前データをbackups/へ保存する。
const args = process.argv.slice(2)
const execute = args.includes('--execute')
const checkBackend = execute || args.includes('--check-backend')
const useGcloudAuth = args.includes('--gcloud-user-auth')
const inputArg = args.find(arg => arg.startsWith('--input='))
const outputArg = args.find(arg => arg.startsWith('--output='))
if (args.some(arg => arg !== '--execute' && arg !== '--check-backend' && arg !== '--gcloud-user-auth' && !arg.startsWith('--input=') && !arg.startsWith('--output=')) ||
    args.filter(arg => arg.startsWith('--input=')).length > 1 ||
    args.filter(arg => arg.startsWith('--output=')).length > 1 ||
    (checkBackend && inputArg) || (execute && outputArg) || (useGcloudAuth && !checkBackend)) {
  throw new Error('引数が不正です。--input はローカルの dry-run、--output は dry-run でのみ指定できます')
}

const source = JSON.parse(await readFile(new URL('../../src/data/okiKisenFares20261101.json', import.meta.url), 'utf8'))
const projectId = 'oki-ferryguide'
const bucketName = 'oki-ferryguide.firebasestorage.app'
const objectName = 'data/fare-master.json'
const versionId = 'oki-kisen-ferry-20261101'
const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/data%2Ffare-master.json?alt=media`

let body
let metadata
let bucket
let file
let db
if (checkBackend) {
  // Firestoreの20件取得時にSDK内部のストリームへ追加されるリスナーを許容する。
  setMaxListeners(50)
  ;({ bucket, db } = await createFareClients({ projectId, bucketName, useGcloudAuth }))
  file = bucket.file(objectName)
  ;[metadata] = await file.getMetadata()
  const generation = Number(metadata.generation)
  if (!Number.isSafeInteger(generation)) throw new Error('Storage generation が不正です')
  ;[body] = await bucket.file(objectName, { generation }).download()
} else if (inputArg) {
  body = await readFile(inputArg.slice('--input='.length))
} else {
  const response = await fetch(`${publicUrl}&check=${Date.now()}`, { cache: 'no-store' })
  if (!response.ok) throw new Error(`公開運賃の取得失敗: HTTP ${response.status}`)
  body = Buffer.from(await response.arrayBuffer())
}

const data = JSON.parse(body.toString('utf8'))
const candidate = reconcileOkiKisenFerry(data, source, versionId)
const changed = !isDeepStrictEqual(candidate, data)
process.stdout.write(`mode=${execute ? 'execute' : 'dry-run'} changed=${changed} ferry=${data.activeVersionIds?.ferry ?? '未設定'} -> ${candidate.activeVersionIds.ferry}\n`)
process.stdout.write(`ferryRoutes=${candidate.fares.filter(fare => fare.type === 'ferry').length} mainlandUnder4m=${candidate.fares.find(fare => fare.route === 'hondo-saigo')?.vehicle?.under4m}\n`)

if (checkBackend) {
  const [versionDoc, fareDocs] = await Promise.all([
    db.collection('fareVersions').doc(versionId).get(),
    db.collection('fares').where('versionId', '==', versionId).get()
  ])
  if (!versionDoc.exists || versionDoc.data().effectiveFrom !== source.effectiveFrom || versionDoc.data().vesselType !== 'ferry') {
    throw new Error('Firestoreの11月版を確認できません')
  }
  const firestoreValidation = validatePublishedFerryFares(fareDocs.docs.map(doc => doc.data()), source, 'Firestore 11月版')
  if (firestoreValidation.errors.length) throw new Error(firestoreValidation.errors.join('\n'))
  process.stdout.write(`firestore=ok fares=${fareDocs.size} generation=${metadata.generation}\n`)
}
if (outputArg) {
  await writeFile(outputArg.slice('--output='.length), `${JSON.stringify(candidate, null, 2)}\n`)
}
if (!execute || !changed) process.exit(0)

const backupName = `backups/fare-master-before-20261101-reconcile-${Date.now()}.json`
await bucket.file(backupName).save(body, {
  metadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
  preconditionOpts: { ifGenerationMatch: 0 }
})
process.stdout.write(`backup=gs://${bucketName}/${backupName}\n`)
await file.save(`${JSON.stringify(candidate, null, 2)}\n`, {
  metadata: {
    contentType: metadata.contentType ?? 'application/json',
    cacheControl: metadata.cacheControl ?? 'public, max-age=3600',
    metadata: metadata.metadata
  },
  preconditionOpts: { ifGenerationMatch: Number(metadata.generation) }
})
const [verifiedBody] = await file.download()
const verified = JSON.parse(verifiedBody.toString('utf8'))
if (!isDeepStrictEqual(verified, candidate)) throw new Error('Storageの書き込み後検証に失敗しました')
const publicResponse = await fetch(`${publicUrl}&verify=${Date.now()}`, { cache: 'no-store' })
if (!publicResponse.ok || !isDeepStrictEqual(await publicResponse.json(), candidate)) {
  throw new Error('公開URLの書き込み後検証に失敗しました')
}
process.stdout.write('verified=ok\n')
