import { describe, expect, it } from 'vitest'
import {
  getAdIslandForLocation,
  getFerryAdSlotId,
  resolveAdIslandId
} from '@/utils/adIsland'

describe('広告配信用の島判定', () => {
  it.each([
    ['HISHIURA', 'nakanoshima'],
    ['BEPPU', 'nishinoshima'],
    ['KURI', 'chiburijima'],
    ['SAIGO', 'dogo'],
    ['AIRPORT_OKI', 'dogo'],
    ['HONDO_SHICHIRUI', 'common'],
    ['AIRPORT_IZUMO', 'common']
  ])('%s を %s と判定する', (locationId, expected) => {
    expect(getAdIslandForLocation(locationId)).toBe(expected)
  })

  it.each([
    ['BUS_AMA_126_01', 'nakanoshima'],
    ['BUS_NISHINOSHIMA_1', 'nishinoshima'],
    ['BUS_CHIBU_1', 'chiburijima'],
    ['BUS_OKINOSHIMA_1', 'dogo']
  ])('バス停 %s を %s と判定する', (locationId, expected) => {
    expect(getAdIslandForLocation(locationId)).toBe(expected)
  })

  it('本土と1島の検索では隠岐側の島を採用する', () => {
    expect(resolveAdIslandId(['HONDO_SHICHIRUI', 'HISHIURA'])).toBe('nakanoshima')
  })

  it('島間の検索では到着地の島を採用する', () => {
    expect(resolveAdIslandId(['BEPPU', 'KURI'])).toBe('chiburijima')
    expect(resolveAdIslandId(['KURI', 'BEPPU'])).toBe('nishinoshima')
    expect(resolveAdIslandId(['HISHIURA', 'SAIGO'])).toBe('dogo')
  })

  it.each([
    ['KURI', 'HONDO_SHICHIRUI'],
    ['HISHIURA', 'HONDO_SAKAIMINATO'],
    ['AIRPORT_OKI', 'AIRPORT_IZUMO'],
    ['AIRPORT_OKI', 'AIRPORT_ITAMI'],
    ['SAIGO', 'BUS_ICHIBATA_CONNECTION_matsue_station'],
    ['BEPPU', 'BUS_HATSUMI_CONNECTION_sakaiminato_station'],
    ['HONDO_SHICHIRUI', 'HONDO_SAKAIMINATO'],
    ['SAIGO', 'HONDO'],
    [undefined, 'HONDO_SHICHIRUI']
  ])('到着地が本土なら %s → %s に本土枠を使う', (departure, arrival) => {
    expect(resolveAdIslandId([departure, arrival])).toBe('mainland')
  })

  it.each([
    ['HONDO_SHICHIRUI', 'HISHIURA', 'nakanoshima'],
    ['HONDO_SAKAIMINATO', 'SAIGO', 'dogo'],
    ['AIRPORT_IZUMO', 'AIRPORT_OKI', 'dogo'],
    ['BUS_ICHIBATA_CONNECTION_matsue_station', 'KURI', 'chiburijima']
  ])('出発地が本土でも到着地の島を使う: %s → %s', (departure, arrival, expected) => {
    expect(resolveAdIslandId([departure, arrival])).toBe(expected)
  })

  it('不明・未指定の目的地は従来どおり島へのフォールバックか共通枠を使う', () => {
    expect(resolveAdIslandId(['HONDO_SHICHIRUI', undefined])).toBe('common')
    expect(resolveAdIslandId(['HONDO_SHICHIRUI', 'UNKNOWN'])).toBe('common')
    expect(resolveAdIslandId(['HONDO_SHICHIRUI'])).toBe('common')
    expect(resolveAdIslandId(['KURI', undefined])).toBe('chiburijima')
    expect(resolveAdIslandId(['KURI', 'UNKNOWN'])).toBe('chiburijima')
    expect(resolveAdIslandId(['KURI', 'HONDO_UNKNOWN'])).toBe('chiburijima')
    expect(resolveAdIslandId(['KURI', 'BUS_ICHIBATA_CONNECTION_'])).toBe('chiburijima')
    expect(resolveAdIslandId([undefined, 'UNKNOWN'])).toBe('common')
    expect(resolveAdIslandId([])).toBe('common')
  })

  it('配置と島に対応する広告枠IDを返す', () => {
    expect(getFerryAdSlotId('primary', 'dogo')).toBe('oki-ferry-transit-dogo')
    expect(getFerryAdSlotId('secondary', 'nakanoshima'))
      .toBe('oki-ferry-transit-nakanoshima-secondary')
    expect(getFerryAdSlotId('timetable-image', 'common'))
      .toBe('oki-ferry-transit-timetable-image')
    expect(getFerryAdSlotId('transit-results-lead', 'chiburijima'))
      .toBe('oki-ferry-transit-chiburijima-transit-results-lead')
    expect(getFerryAdSlotId('transit-results-lead-secondary', 'dogo'))
      .toBe('oki-ferry-transit-dogo-transit-results-lead-secondary')
  })

  it.each([
    ['primary', 'oki-ferry-transit-mainland'],
    ['secondary', 'oki-ferry-transit-mainland-secondary'],
    ['timetable-image', 'oki-ferry-transit-mainland-timetable-image'],
    ['transit-results-lead', 'oki-ferry-transit-mainland-transit-results-lead'],
    ['transit-results-lead-secondary', 'oki-ferry-transit-mainland-transit-results-lead-secondary'],
    ['transit-results-image', 'oki-ferry-transit-mainland-transit-results-image']
  ] as const)('本土向け %s の広告枠IDを返す', (placement, expected) => {
    expect(getFerryAdSlotId(placement, 'mainland')).toBe(expected)
  })
})
