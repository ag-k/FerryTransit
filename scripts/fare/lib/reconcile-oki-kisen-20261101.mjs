import { validatePublishedFerryFares } from './published-fare-validation.mjs'

const effectiveTimestamp = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`不正な適用開始日: ${value}`)
  }
  const timestamp = Date.parse(`${value}T00:00:00+09:00`)
  if (!Number.isFinite(timestamp) || new Date(timestamp + 9 * 60 * 60 * 1000).toISOString().slice(0, 10) !== value) {
    throw new Error(`不正な適用開始日: ${value}`)
  }
  return timestamp
}

// 適用日時を過ぎた版だけを、従来形式の運賃一覧と有効版IDへ反映する。
export const reconcileOkiKisenFerry = (data, source, versionId, now = new Date()) => {
  if (!data || !Array.isArray(data.versions) || !Array.isArray(data.fares)) {
    throw new Error('公開運賃データの構造が不正です')
  }
  const nowTimestamp = now instanceof Date ? now.getTime() : NaN
  if (!Number.isFinite(nowTimestamp)) throw new Error('判定日時が不正です')

  const eligible = data.versions
    .filter(version => version.vesselType === 'ferry')
    .map(version => ({ version, timestamp: effectiveTimestamp(version.effectiveFrom) }))
    .filter(item => item.timestamp <= nowTimestamp)
    .sort((a, b) => b.timestamp - a.timestamp)
  if (!eligible.length || eligible[0].version.id !== versionId || eligible[0].version.effectiveFrom !== source.effectiveFrom) {
    throw new Error('指定した11月版が現在有効なフェリー版ではありません')
  }
  if (eligible[1]?.timestamp === eligible[0].timestamp) {
    throw new Error('同じ適用開始日のフェリー版が複数あります')
  }

  const version = eligible[0].version
  const validation = validatePublishedFerryFares(version.fares, source, '11月版')
  if (validation.errors.length) throw new Error(validation.errors.join('\n'))
  for (const fare of version.fares) {
    if (fare.type !== 'ferry' || fare.car3m !== fare.vehicle.under3m ||
        fare.car4m !== fare.vehicle.under4m || fare.car5m !== fare.vehicle.under5m) {
      throw new Error(`11月版の車両運賃が不整合です: ${fare.route}`)
    }
  }

  const byRoute = new Map(version.fares.map(fare => [fare.route, fare]))
  const currentFares = data.fares.filter(fare => fare.type === 'ferry')
  const currentRoutes = new Set(currentFares.map(fare => fare.route))
  if (currentFares.length !== byRoute.size || currentRoutes.size !== byRoute.size ||
      [...currentRoutes].some(route => !byRoute.has(route))) {
    throw new Error('公開中の従来形式のフェリー区間が11月版と一致しません')
  }

  return {
    ...data,
    fares: data.fares.map(fare => fare.type === 'ferry' ? byRoute.get(fare.route) : fare),
    activeVersionIds: { ...data.activeVersionIds, ferry: version.id }
  }
}
