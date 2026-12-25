import type { ServiceStatusGroup, ServiceStatusLanguage } from './topics'

export const shipsByGroup = {
  'oki-kisen': ['ferry', 'rainbowJet'],
  dozen: ['isokaze', 'ferryDozen']
} as const

type Ship = typeof shipsByGroup[ServiceStatusGroup][number]
type State = 'normal' | 'cancelled' | 'partial' | 'changed' | 'conditional' | 'suspended' | 'kuriCancelled'
type Notice = Exclude<State, 'normal'> | 'resumed'

interface ShipState {
  state: State
  details: string
}

export type ServiceStatusSnapshot = Partial<Record<Ship, ShipState>>
export type ServiceStatusChanges = Partial<Record<Ship, Notice>>

const normalize = (value: unknown) => typeof value === 'string'
  ? value.normalize('NFKC').trim().replace(/\s+/g, ' ')
  : ''

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}

const classifyFerry = (label: string): State | undefined => {
  if (/一部欠航|(?:\d+|午前|午後)便(?:目|のみ)?欠航|partial.*cancel/i.test(label)) return 'partial'
  if (/欠航|cancel/i.test(label)) return 'cancelled'
  if (/休航|運休|suspended/i.test(label)) return 'suspended'
  if (/条件|conditional/i.test(label)) return 'conditional'
  if (/変更|遅延|changed|delay/i.test(label)) return 'changed'
  if (/定期運航|通常運航|平常運航|全便運航|運航再開|^運航中$|normal|in operation|resumed/i.test(label)) return 'normal'
  return undefined
}

const readFerry = (value: unknown, comment: unknown): ShipState | undefined => {
  const label = normalize(value)
  const state = classifyFerry(label)
  if (!state) return
  return { state, details: state === 'normal' ? '' : JSON.stringify([label, normalize(comment)]) }
}

const localShipStates: Record<'isokaze' | 'ferryDozen', Partial<Record<string, State>>> = {
  isokaze: { 0: 'normal', 1: 'cancelled', 2: 'partial', 3: 'changed', 4: 'normal', 5: 'changed' },
  ferryDozen: { 0: 'normal', 1: 'cancelled', 2: 'partial', 3: 'kuriCancelled', 4: 'normal', 5: 'changed' }
}

const readTrips = (value: unknown) => Array.isArray(value) ? value.map(trip => {
  const record = asRecord(trip)
  return [record.departure, record.departure_time ?? record.departureTime, record.arrival, record.via].map(normalize)
}) : []

const readLocalShip = (ship: 'isokaze' | 'ferryDozen', value: unknown): ShipState | undefined => {
  const record = asRecord(value)
  const code = typeof record.status === 'number' ? String(record.status) : normalize(record.status)
  if (!/^[0-5]$/.test(code)) return
  const state = localShipStates[ship][code]
  if (!state) return
  const details = [
    record.summary, record.reason, record.comment, record.departure,
    record.start_time ?? record.startTime, record.arrival
  ].map(normalize)
  return {
    state,
    details: state === 'normal' ? '' : JSON.stringify([
      details, readTrips(record.extraShips ?? record.extra_ships), readTrips(record.lastShips ?? record.last_ships)
    ])
  }
}

export const readServiceStatus = (payload: unknown): ServiceStatusSnapshot => {
  if (!Array.isArray(payload)) throw new Error('Unexpected ship status response')
  const [isokaze, dozen, operator] = payload
  const ferry = asRecord(operator)
  return {
    ferry: readFerry(ferry.ferry_state || ferry.ferryState, ferry.ferry_comment || ferry.ferryComment),
    rainbowJet: readFerry(ferry.fast_ferry_state || ferry.fastFerryState, ferry.fast_ferry_comment || ferry.fastFerryComment),
    isokaze: readLocalShip('isokaze', isokaze),
    ferryDozen: readLocalShip('ferryDozen', dozen)
  }
}

export const compareServiceStatus = (
  group: ServiceStatusGroup,
  previous: ServiceStatusSnapshot,
  observed: ServiceStatusSnapshot
) => {
  const snapshot = { ...previous }
  const changes: ServiceStatusChanges = {}
  for (const ship of shipsByGroup[group]) {
    const next = observed[ship]
    if (!next) continue
    const before = previous[ship]
    snapshot[ship] = next
    if (!before || (before.state === next.state && before.details === next.details)) continue
    changes[ship] = next.state === 'normal' ? 'resumed' : next.state
  }
  return { snapshot, changes }
}

const titles = {
  ja: { 'oki-kisen': '隠岐汽船の運航状況', dozen: '島前内航船の運航状況' },
  en: { 'oki-kisen': 'Oki Kisen service status', dozen: 'Dōzen inter-island service status' }
}

const shipLabels = {
  ja: { ferry: 'フェリー', rainbowJet: 'レインボージェット', isokaze: 'いそかぜ', ferryDozen: 'フェリーどうぜん' },
  en: { ferry: 'Ferries', rainbowJet: 'Rainbow Jet', isokaze: 'Isokaze', ferryDozen: 'Ferry Dōzen' }
}

const statusLabels: Record<ServiceStatusLanguage, Record<Notice, string>> = {
  ja: { cancelled: '欠航', partial: '一部欠航', changed: '運航に変更あり', conditional: '条件付き運航',
    suspended: '休航', resumed: '通常運航に復帰', kuriCancelled: '来居港は欠航' },
  en: { cancelled: 'Canceled', partial: 'Some sailings canceled', changed: 'Service changed', conditional: 'Conditional service',
    suspended: 'Suspended', resumed: 'Normal service restored', kuriCancelled: 'Kuri Port service canceled' }
}

export const buildServiceStatusNotification = (
  group: ServiceStatusGroup,
  language: ServiceStatusLanguage,
  changes: ServiceStatusChanges
) => ({
  title: titles[language][group],
  body: Object.entries(changes).map(([ship, status]) =>
    `${shipLabels[language][ship as Ship]}${language === 'ja' ? '：' : ': '}${statusLabels[language][status]}`
  ).join(language === 'ja' ? '／' : ' · ')
})
