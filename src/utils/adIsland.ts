export type AdIslandId = 'common' | 'mainland' | 'nakanoshima' | 'nishinoshima' | 'chiburijima' | 'dogo'
export type AdPlacement =
  | 'primary'
  | 'secondary'
  | 'timetable-image'
  | 'transit-results-lead'
  | 'transit-results-lead-secondary'
  | 'transit-results-image'

const LOCATION_ISLANDS: Readonly<Record<string, Exclude<AdIslandId, 'common' | 'mainland'>>> = {
  HISHIURA: 'nakanoshima',
  BEPPU: 'nishinoshima',
  KURI: 'chiburijima',
  SAIGO: 'dogo',
  AIRPORT_OKI: 'dogo'
}

const BUS_STOP_PREFIX_ISLANDS = [
  ['BUS_AMA_', 'nakanoshima'],
  ['BUS_NISHINOSHIMA_', 'nishinoshima'],
  ['BUS_CHIBU_', 'chiburijima'],
  ['BUS_OKINOSHIMA_', 'dogo']
] as const

const MAINLAND_DESTINATIONS = new Set([
  'HONDO',
  'HONDO_SHICHIRUI',
  'HONDO_SAKAIMINATO',
  'AIRPORT_IZUMO',
  'AIRPORT_ITAMI'
])
const MAINLAND_BUS_STOP_PREFIXES = ['BUS_ICHIBATA_CONNECTION_', 'BUS_HATSUMI_CONNECTION_'] as const

const isMainlandDestination = (locationId?: string): boolean => Boolean(locationId && (
  MAINLAND_DESTINATIONS.has(locationId)
  || MAINLAND_BUS_STOP_PREFIXES.some(prefix => locationId.startsWith(prefix) && locationId.length > prefix.length)
))

export const getAdIslandForLocation = (locationId?: string): AdIslandId => {
  if (!locationId) return 'common'
  const direct = LOCATION_ISLANDS[locationId]
  if (direct) return direct

  return BUS_STOP_PREFIX_ISLANDS.find(([prefix]) => locationId.startsWith(prefix))?.[1] ?? 'common'
}

/**
 * 到着地が本土なら本土枠を使い、それ以外は従来どおり到着地の島を優先する。
 * 到着地が不明な場合は出発地の島を使い、島が特定できない場合は共通枠にする。
 */
export const resolveAdIslandId = (locationIds: readonly (string | undefined)[]): AdIslandId => {
  const destination = locationIds.length >= 2 ? locationIds[locationIds.length - 1] : undefined
  if (isMainlandDestination(destination)) return 'mainland'
  for (let index = locationIds.length - 1; index >= 0; index -= 1) {
    const island = getAdIslandForLocation(locationIds[index])
    if (island !== 'common') return island
  }
  return 'common'
}

export const getFerryAdSlotId = (placement: AdPlacement, islandId: AdIslandId): string => {
  if (islandId === 'common') {
    if (placement === 'primary') return 'oki-ferry-transit-common'
    if (placement === 'secondary') return 'oki-ferry-transit-common-secondary'
    if (placement === 'timetable-image') return 'oki-ferry-transit-timetable-image'
    if (placement === 'transit-results-lead') return 'oki-ferry-transit-transit-results-lead'
    if (placement === 'transit-results-lead-secondary') {
      return 'oki-ferry-transit-transit-results-lead-secondary'
    }
    return 'oki-ferry-transit-transit-results-image'
  }

  if (placement === 'primary') return `oki-ferry-transit-${islandId}`
  return `oki-ferry-transit-${islandId}-${placement}`
}
