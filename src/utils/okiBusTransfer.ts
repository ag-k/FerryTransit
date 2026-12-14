import type { TransitSegment, Trip } from '@/types'

const HOSPITAL = 'BUS_OKINOSHIMA_oki_hospital'
const LOCAL_ROUTES = new Set([
  'OKI_ICHIBATA_LOOP_LEFT', 'OKI_ICHIBATA_LOOP_RIGHT',
  'OKI_ICHIBATA_SUISAN', 'OKI_ICHIBATA_OKI_HIGH'
])
const OUTLYING_ROUTES = new Set([
  'OKI_ICHIBATA_TSUMA', 'OKI_ICHIBATA_GOKA',
  'OKI_ICHIBATA_NAKAMURA', 'OKI_ICHIBATA_FUSE'
])

type BusLeg = Pick<Trip, 'mode' | 'operatorId' | 'vehicleId' | 'departure' | 'arrival'>

export const isOkiBusTransfer = (first: BusLeg, second: BusLeg): boolean => {
  if (first.mode !== 'BUS' || second.mode !== 'BUS' ||
    first.operatorId !== 'OKI_ICHIBATA' || second.operatorId !== 'OKI_ICHIBATA' ||
    first.arrival !== second.departure) return false

  const firstRoute = first.vehicleId || ''
  const secondRoute = second.vehicleId || ''
  return (LOCAL_ROUTES.has(firstRoute) && OUTLYING_ROUTES.has(secondRoute)) ||
    (OUTLYING_ROUTES.has(firstRoute) && LOCAL_ROUTES.has(secondRoute))
}

export const isOkiHospitalTransfer = (first: BusLeg, second: BusLeg): boolean =>
  first.arrival === HOSPITAL && isOkiBusTransfer(first, second)

export const isOkiTransferFarePair = (first: TransitSegment, second: TransitSegment): boolean => {
  const knownFare = (segment: TransitSegment) => Number.isFinite(segment.fare) && segment.fare > 0 &&
    (!segment.fareStatus || segment.fareStatus === 'KNOWN')
  return isOkiBusTransfer(first, second) && knownFare(first) && knownFare(second) &&
    first.arrivalTime.getTime() <= second.departureTime.getTime()
}

export const hasOkiTransferFare = (segments: TransitSegment[]): boolean =>
  segments.some((segment, index) => !!segments[index + 1] && isOkiTransferFarePair(segment, segments[index + 1]!))

export const isOkiTransferFareSegment = (segments: TransitSegment[], index: number): boolean =>
  (!!segments[index - 1] && isOkiTransferFarePair(segments[index - 1]!, segments[index]!)) ||
  (!!segments[index + 1] && isOkiTransferFarePair(segments[index]!, segments[index + 1]!))
