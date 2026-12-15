import { describe, expect, it } from 'vitest'
import { isOkiHospitalTransfer, isOkiTransferFarePair } from '@/utils/okiBusTransfer'
import type { TransitSegment } from '@/types'

const hospital = 'BUS_OKINOSHIMA_oki_hospital'
const local = {
  mode: 'BUS' as const, operatorId: 'OKI_ICHIBATA', vehicleId: 'OKI_ICHIBATA_LOOP_LEFT',
  departure: 'BUS_OKINOSHIMA_port_mae', arrival: hospital
}
const outlying = {
  mode: 'BUS' as const, operatorId: 'OKI_ICHIBATA', vehicleId: 'OKI_ICHIBATA_TSUMA',
  departure: hospital, arrival: 'BUS_OKINOSHIMA_tsuma_mukoyama'
}

describe('隠岐病院での対象路線間の乗り継ぎ', () => {
  it('対象の循環線と方面線の双方の方向を判定する', () => {
    expect(isOkiHospitalTransfer(local, outlying)).toBe(true)
    expect(isOkiHospitalTransfer({ ...outlying, departure: outlying.arrival, arrival: hospital },
      { ...local, departure: hospital, arrival: local.departure })).toBe(true)
  })

  it('別事業者、空港バス、同じ路線群、別の停留所を対象にしない', () => {
    expect(isOkiHospitalTransfer(local, { ...outlying, operatorId: 'OTHER' })).toBe(false)
    expect(isOkiHospitalTransfer(local, { ...outlying, vehicleId: 'OKI_AIRPORT_BUS' })).toBe(false)
    expect(isOkiHospitalTransfer(local, { ...outlying, vehicleId: 'OKI_ICHIBATA_LOOP_RIGHT' })).toBe(false)
    expect(isOkiHospitalTransfer(local, { ...outlying, departure: 'BUS_OKINOSHIMA_yakuba_mae' })).toBe(false)
  })
})

describe('対象路線の乗継券運賃', () => {
  it('病院以外でも同じ停留所で対象路線を乗り継ぐ場合は対象とし、異なる停留所は対象外とする', () => {
    const transfer = 'BUS_OKINOSHIMA_yakuba_mae'
    const first = {
      ...local, arrival: transfer, tripId: '1', ship: 'BUS', status: 0, fare: 500,
      departureTime: new Date('2027-01-01T05:00:00Z'),
      arrivalTime: new Date('2027-01-01T05:10:00Z')
    } satisfies TransitSegment
    const second = {
      ...outlying, departure: transfer, tripId: '2', ship: 'BUS', status: 0, fare: 500,
      departureTime: new Date('2027-01-01T05:20:00Z'),
      arrivalTime: new Date('2027-01-01T05:40:00Z')
    } satisfies TransitSegment

    expect(isOkiTransferFarePair(first, second)).toBe(true)
    expect(isOkiTransferFarePair(first, { ...second, departure: hospital })).toBe(false)
    expect(isOkiTransferFarePair(first, { ...second, operatorId: 'OTHER' })).toBe(false)
  })
})
