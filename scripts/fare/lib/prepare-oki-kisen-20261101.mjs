import { categoryForFare, validatePublishedFerryFares } from './published-fare-validation.mjs'
import { reconcileOkiKisenFerry } from './reconcile-oki-kisen-20261101.mjs'

export const prepareOkiKisenNovember = (data, juneSource, novemberSource, versionId, now = new Date()) => {
  if (!data || !Array.isArray(data.versions) || !Array.isArray(data.fares)) {
    throw new Error('公開運賃データの構造が不正です')
  }
  if (data.versions.some(version => version.vesselType === 'ferry' &&
      (version.id === versionId || version.effectiveFrom === novemberSource.effectiveFrom))) {
    throw new Error('11月版が既に存在します')
  }
  const old = data.versions.find(version => version.id === data.activeVersionIds?.ferry && version.vesselType === 'ferry')
  if (!old || old.effectiveFrom !== juneSource.effectiveFrom) throw new Error('現行フェリー版が6月版ではありません')

  const oldVersion = validatePublishedFerryFares(old.fares, juneSource, '現行版')
  const oldTopLevel = validatePublishedFerryFares(data.fares.filter(fare => fare.type === 'ferry'), juneSource, '公開中の運賃一覧')
  if (oldVersion.errors.length || oldTopLevel.errors.length) {
    throw new Error([...oldVersion.errors, ...oldTopLevel.errors].join('\n'))
  }

  const fares = old.fares.map(fare => {
    const category = novemberSource.categories[categoryForFare(fare)]
    if (!category) throw new Error(`区間不明: ${fare.route}`)
    const vehicle = category.vehicle
    return { ...fare, vehicle, car3m: vehicle.under3m, car4m: vehicle.under4m, car5m: vehicle.under5m }
  })
  const validation = validatePublishedFerryFares(fares, novemberSource, '11月版')
  if (validation.errors.length) throw new Error(validation.errors.join('\n'))
  const version = {
    id: versionId,
    vesselType: 'ferry',
    name: novemberSource.name,
    description: '自動車航送運賃改定',
    effectiveFrom: novemberSource.effectiveFrom,
    fares
  }
  const candidate = reconcileOkiKisenFerry({ ...data, versions: [...data.versions, version] }, novemberSource, versionId, now)
  return { candidate, version, fares, sourceVersionId: old.id, fingerprint: validation.fingerprint }
}
