import { describe, expect, it } from 'vitest'
import june from '../../../data/okiKisenFares20260601.json'
import november from '../../../data/okiKisenFares20261101.json'
import { reconcileOkiKisenFerry } from '../../../../scripts/fare/lib/reconcile-oki-kisen-20261101.mjs'

const pairs = {
  'hondo-oki': [['HONDO', 'SAIGO'], ['HONDO', 'BEPPU'], ['HONDO', 'HISHIURA'], ['HONDO', 'KURI']],
  'dozen-dogo': [['SAIGO', 'BEPPU'], ['SAIGO', 'HISHIURA'], ['SAIGO', 'KURI']],
  'beppu-hishiura': [['BEPPU', 'HISHIURA']],
  'hishiura-kuri': [['HISHIURA', 'KURI']],
  'kuri-beppu': [['KURI', 'BEPPU']]
} as const

const faresFor = (source: { categories: typeof november.categories }) => Object.entries(pairs).flatMap(([categoryId, routes]) => {
  const values = source.categories[categoryId as keyof typeof source.categories]
  return routes.flatMap(([left, right]) => ([[left, right], [right, left]] as const).map(([departure, arrival]) => ({
    type: 'ferry',
    route: `${departure.toLowerCase()}-${arrival.toLowerCase()}`,
    departure,
    arrival,
    adult: values.seatClass.class2,
    child: Math.ceil(values.seatClass.class2 / 2 / 10) * 10,
    seatClass: values.seatClass,
    vehicle: values.vehicle,
    car3m: values.vehicle.under3m,
    car4m: values.vehicle.under4m,
    car5m: values.vehicle.under5m
  })))
})

const versionId = 'oki-kisen-ferry-20261101'
const highspeedFare = { type: 'highspeed', route: 'hondo-oki', adult: 7360 }
const fixture = () => ({
  fares: [...faresFor(june), highspeedFare],
  versions: [
    { id: 'june', vesselType: 'ferry', effectiveFrom: '2026-06-01', fares: faresFor(june) },
    { id: versionId, vesselType: 'ferry', effectiveFrom: '2026-11-01', fares: faresFor(november) },
    { id: 'highspeed', vesselType: 'highspeed', effectiveFrom: '2026-06-01', fares: [highspeedFare] }
  ],
  activeVersionIds: { ferry: 'june', highspeed: 'highspeed' },
  notes: ['維持する']
})
const effectiveTime = new Date('2026-10-31T15:00:00Z')

describe('reconcileOkiKisenFerry', () => {
  it('11月版、従来形式の20区間、有効版IDを一致させ、他のデータを保持する', () => {
    const original = fixture()
    const result = reconcileOkiKisenFerry(original, november, versionId, effectiveTime) as ReturnType<typeof fixture>

    expect(result.activeVersionIds).toEqual({ ferry: versionId, highspeed: 'highspeed' })
    expect(result.fares.filter(fare => fare.type === 'ferry')).toEqual(faresFor(november))
    expect(result.fares.find(fare => fare.type === 'highspeed')).toEqual(highspeedFare)
    expect(result.versions).toEqual(original.versions)
    expect(result.notes).toEqual(['維持する'])
    expect(original.activeVersionIds.ferry).toBe('june')
    expect((original.fares[0] as ReturnType<typeof faresFor>[number]).vehicle.under4m).toBe(18260)
    expect(reconcileOkiKisenFerry(result, november, versionId, effectiveTime)).toEqual(result)
  })

  it('日本時間の適用開始前には旧版を上書きしない', () => {
    expect(() => reconcileOkiKisenFerry(fixture(), november, versionId, new Date('2026-10-31T14:59:59Z')))
      .toThrow('現在有効なフェリー版ではありません')
    expect(() => reconcileOkiKisenFerry(fixture(), november, versionId, effectiveTime)).not.toThrow()
  })

  it('後の改定版または同じ適用日の別版が有効な場合は上書きしない', () => {
    const later = fixture()
    later.versions.push({ id: 'later', vesselType: 'ferry', effectiveFrom: '2026-12-01', fares: faresFor(november) })
    expect(() => reconcileOkiKisenFerry(later, november, versionId, new Date('2026-12-01T00:00:00+09:00')))
      .toThrow('現在有効なフェリー版ではありません')

    const duplicate = fixture()
    duplicate.versions.push({ id: 'duplicate', vesselType: 'ferry', effectiveFrom: '2026-11-01', fares: faresFor(november) })
    expect(() => reconcileOkiKisenFerry(duplicate, november, versionId, effectiveTime))
      .toThrow('同じ適用開始日')
  })

  it('改定額や従来形式の区間が不正なら公開候補を作らない', () => {
    const wrongFare = fixture()
    const firstFare = wrongFare.versions[1]!.fares[0] as ReturnType<typeof faresFor>[number]
    firstFare.vehicle = { ...november.categories['hondo-oki'].vehicle, under4m: 18260 }
    expect(() => reconcileOkiKisenFerry(wrongFare, november, versionId, effectiveTime)).toThrow('vehicle不一致')

    const missingRoute = fixture()
    missingRoute.fares.shift()
    expect(() => reconcileOkiKisenFerry(missingRoute, november, versionId, effectiveTime)).toThrow('区間が11月版と一致しません')
  })
})
