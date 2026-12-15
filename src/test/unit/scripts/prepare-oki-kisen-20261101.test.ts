import { describe, expect, it } from 'vitest'
import june from '../../../data/okiKisenFares20260601.json'
import november from '../../../data/okiKisenFares20261101.json'
import { prepareOkiKisenNovember } from '../../../../scripts/fare/lib/prepare-oki-kisen-20261101.mjs'

const pairs = {
  'hondo-oki': [['HONDO', 'SAIGO'], ['HONDO', 'BEPPU'], ['HONDO', 'HISHIURA'], ['HONDO', 'KURI']],
  'dozen-dogo': [['SAIGO', 'BEPPU'], ['SAIGO', 'HISHIURA'], ['SAIGO', 'KURI']],
  'beppu-hishiura': [['BEPPU', 'HISHIURA']],
  'hishiura-kuri': [['HISHIURA', 'KURI']],
  'kuri-beppu': [['KURI', 'BEPPU']]
} as const

const juneFares = () => Object.entries(pairs).flatMap(([categoryId, routes]) => {
  const values = june.categories[categoryId as keyof typeof june.categories]
  return routes.flatMap(([left, right]) => ([[left, right], [right, left]] as const).map(([departure, arrival]) => ({
    type: 'ferry', route: `${departure.toLowerCase()}-${arrival.toLowerCase()}`, departure, arrival,
    adult: values.seatClass.class2, child: Math.ceil(values.seatClass.class2 / 2 / 10) * 10,
    seatClass: values.seatClass, vehicle: values.vehicle,
    car3m: values.vehicle.under3m, car4m: values.vehicle.under4m, car5m: values.vehicle.under5m
  })))
})
const fixture = () => ({
  fares: [...juneFares(), { type: 'highspeed', route: 'hondo-oki', adult: 7360 }],
  versions: [{ id: 'june', vesselType: 'ferry', effectiveFrom: '2026-06-01', fares: juneFares() }],
  activeVersionIds: { ferry: 'june', highspeed: 'highspeed' },
  notes: ['維持する']
})
const versionId = 'oki-kisen-ferry-20261101'
const effectiveTime = new Date('2026-10-31T15:00:00Z')

describe('prepareOkiKisenNovember', () => {
  it('開発環境の6月版から、他のデータを保持して11月版の20方向を作る', () => {
    const original = fixture()
    const { candidate, fares, sourceVersionId } = prepareOkiKisenNovember(original, june, november, versionId, effectiveTime) as {
      candidate: ReturnType<typeof fixture>, fares: ReturnType<typeof juneFares>, sourceVersionId: string
    }
    expect(sourceVersionId).toBe('june')
    expect(candidate.activeVersionIds).toEqual({ ferry: versionId, highspeed: 'highspeed' })
    expect(candidate.versions).toHaveLength(2)
    expect(fares).toHaveLength(20)
    expect(fares.find(fare => fare.route === 'hondo-saigo')?.vehicle.under4m).toBe(19910)
    expect(candidate.fares.find(fare => fare.type === 'highspeed')).toEqual({ type: 'highspeed', route: 'hondo-oki', adult: 7360 })
    expect(candidate.notes).toEqual(['維持する'])
    expect(original.activeVersionIds.ferry).toBe('june')
    expect(original.versions).toHaveLength(1)
  })

  it('適用開始前は11月版を有効にしない', () => {
    expect(() => prepareOkiKisenNovember(fixture(), june, november, versionId, new Date('2026-10-31T14:59:59Z')))
      .toThrow('現在有効なフェリー版ではありません')
  })

  it('11月版の重複、旧版の不正な金額、欠損した区間を拒否する', () => {
    const duplicate = fixture()
    duplicate.versions.push({ id: versionId, vesselType: 'ferry', effectiveFrom: '2026-11-01', fares: juneFares() })
    expect(() => prepareOkiKisenNovember(duplicate, june, november, versionId, effectiveTime)).toThrow('既に存在')

    const wrong = fixture()
    wrong.versions[0]!.fares[0]!.vehicle = { ...june.categories['hondo-oki'].vehicle, under4m: 19910 }
    expect(() => prepareOkiKisenNovember(wrong, june, november, versionId, effectiveTime)).toThrow('vehicle不一致')

    const missing = fixture()
    missing.fares.shift()
    expect(() => prepareOkiKisenNovember(missing, june, november, versionId, effectiveTime)).toThrow('20件ではありません')
  })
})
