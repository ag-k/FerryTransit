import { describe, expect, it } from 'vitest'
import { isOkiHospitalTransfer } from '@/utils/okiBusTransfer'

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
