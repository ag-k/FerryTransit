import { createHash } from 'crypto'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import {
  buildKanko2027Trips,
  resolveVoyages,
  updateKanko2027Timetable
} from '../../../../scripts/timetable/update-oki-kanko-2027.mjs'

const readJson = (path: string) => JSON.parse(readFileSync(resolve(process.cwd(), path), 'utf8'))
const source = readJson('gtfs/raw/ferry/oki-kanko-2027.json')
const previousIsokaze = readJson('gtfs/raw/ferry/oki-kanko-isokaze-2026.json')
const previousDouzen = readJson('gtfs/raw/ferry/oki-kanko-douzen-2026.json')
const trips = buildKanko2027Trips(source)

const activeOn = (name: string, date: string) => trips.filter((trip: any) => (
  trip.name === name && trip.start_date <= date && trip.end_date >= date
))
const legs = (name: string, pattern: string) => resolveVoyages(source.vessels[name].patterns, pattern).flat()
const route = (tripsForDay: any[], departure: string, time: string, arrival: string) => (
  tripsForDay.find(trip => trip.departure === departure && trip.departure_time === time && trip.arrival === arrival)
)

describe('隠岐観光 令和9年時刻表', () => {
  it('公式PDFの保存ファイルと出典ハッシュが一致する', () => {
    const paths: Record<string, string> = {
      isokaze: 'gtfs/pdf/ferry/oki-kanko-isokaze-2027.pdf',
      isokaze_suspension: 'gtfs/pdf/ferry/oki-kanko-isokaze-temp-2027.pdf',
      douzen: 'gtfs/pdf/ferry/oki-kanko-douzen-2027.pdf'
    }
    for (const [key, path] of Object.entries(paths)) {
      expect(createHash('sha256').update(readFileSync(resolve(process.cwd(), path))).digest('hex'))
        .toBe(source.source.documents[key].sha256)
    }
  })

  it('通常期と秋季の全区間は照合済みの既存パターンと一致する', () => {
    expect(legs('ISOKAZE', 'regular')).toEqual(previousIsokaze.patterns['two-vessel-regular'].legs)
    expect(legs('ISOKAZE', 'autumn')).toEqual(previousIsokaze.patterns['two-vessel-september'].legs)
    expect(legs('FERRY_DOZEN', 'regular')).toEqual(previousDouzen.patterns['two-vessel'].legs)
    expect(legs('FERRY_DOZEN', 'summer')).toEqual(previousDouzen.patterns['three-vessel'].legs)
  })

  it('年末年始のいそかぜ全17区間を公式表どおり登録する', () => {
    expect(legs('ISOKAZE', 'new-year')).toEqual([
      ['BEPPU', '8:00', 'HISHIURA', '8:08'], ['HISHIURA', '8:10', 'BEPPU', '8:18'],
      ['BEPPU', '8:20', 'KURI', '8:39'], ['KURI', '8:41', 'HISHIURA', '9:01'],
      ['HISHIURA', '9:03', 'BEPPU', '9:11'], ['BEPPU', '12:00', 'HISHIURA', '12:08'],
      ['HISHIURA', '12:10', 'KURI', '12:30'], ['KURI', '12:35', 'HISHIURA', '12:55'],
      ['HISHIURA', '12:57', 'BEPPU', '13:05'], ['BEPPU', '13:15', 'HISHIURA', '13:23'],
      ['HISHIURA', '13:25', 'BEPPU', '13:33'], ['BEPPU', '13:45', 'KURI', '14:03'],
      ['KURI', '15:00', 'BEPPU', '15:19'], ['BEPPU', '17:15', 'HISHIURA', '17:23'],
      ['HISHIURA', '17:25', 'KURI', '17:45'], ['KURI', '17:47', 'HISHIURA', '18:07'],
      ['HISHIURA', '18:09', 'BEPPU', '18:17']
    ])
  })

  it('フェリーどうぜんの年末年始と元日を区別する', () => {
    expect(legs('FERRY_DOZEN', 'new-year')).toEqual([
      ['HISHIURA', '9:15', 'BEPPU', '9:30'], ['BEPPU', '9:35', 'HISHIURA', '9:47'],
      ['HISHIURA', '11:00', 'BEPPU', '11:15'], ['BEPPU', '11:30', 'HISHIURA', '11:42'],
      ['HISHIURA', '16:00', 'BEPPU', '16:15'], ['BEPPU', '16:20', 'HISHIURA', '16:32'],
      ['HISHIURA', '17:20', 'BEPPU', '17:35'], ['BEPPU', '17:40', 'HISHIURA', '17:52']
    ])
    expect(legs('FERRY_DOZEN', 'new-years-day')).toEqual([
      ['HISHIURA', '15:30', 'BEPPU', '15:45'], ['BEPPU', '15:50', 'HISHIURA', '16:02'],
      ['HISHIURA', '17:20', 'BEPPU', '17:35'], ['BEPPU', '17:40', 'HISHIURA', '17:52']
    ])
    expect(activeOn('FERRY_DOZEN', '2026/12/31')).toHaveLength(8)
    expect(activeOn('FERRY_DOZEN', '2027/01/01')).toHaveLength(4)
    expect(activeOn('FERRY_DOZEN', '2027/01/02')).toHaveLength(8)
    expect(activeOn('FERRY_DOZEN', '2027/01/03')).toHaveLength(8)
  })

  it('お盆のいそかぜ7・8便だけを通常期から変更する', () => {
    const regular = resolveVoyages(source.vessels.ISOKAZE.patterns, 'regular')
    const summer = resolveVoyages(source.vessels.ISOKAZE.patterns, 'summer')
    expect(summer.filter((voyage: any, index: number) => JSON.stringify(voyage) !== JSON.stringify(regular[index])))
      .toEqual([
        [['KURI', '13:50', 'BEPPU', '14:07'], ['BEPPU', '14:10', 'HISHIURA', '14:17'], ['HISHIURA', '14:19', 'KURI', '14:37']],
        [['KURI', '15:00', 'BEPPU', '15:17'], ['BEPPU', '15:30', 'HISHIURA', '15:37'], ['HISHIURA', '15:40', 'BEPPU', '15:47'], ['BEPPU', '16:10', 'KURI', '16:27']]
      ])
  })

  it('全日の対象期間を隙間なく、期間外には便を作らない', () => {
    expect(trips).toHaveLength(327)
    for (let day = Date.UTC(2026, 11, 31); day <= Date.UTC(2027, 11, 30); day += 86400000) {
      const date = new Date(day).toISOString().slice(0, 10).replaceAll('-', '/')
      const newYear = date <= '2027/01/03'
      expect(activeOn('ISOKAZE', date), date).toHaveLength(newYear ? 17 : 46)
      expect(activeOn('FERRY_DOZEN', date), date).toHaveLength(newYear ? (date === '2027/01/01' ? 4 : 8) : 20)
    }
    expect(activeOn('ISOKAZE', '2026/12/30')).toHaveLength(0)
    expect(activeOn('FERRY_DOZEN', '2027/12/31')).toHaveLength(0)
  })

  it('お盆と秋季の開始日・終了日を間違えない', () => {
    for (const date of ['2027/08/09', '2027/08/17', '2027/08/31', '2027/11/01']) {
      expect(route(activeOn('ISOKAZE', date), 'HISHIURA', '17:29', 'KURI'), date).toBeTruthy()
    }
    for (const date of ['2027/09/01', '2027/10/31']) {
      expect(route(activeOn('ISOKAZE', date), 'HISHIURA', '17:39', 'KURI'), date).toBeTruthy()
      expect(route(activeOn('ISOKAZE', date), 'HISHIURA', '17:29', 'KURI'), date).toBeUndefined()
    }
    for (const date of ['2027/08/10', '2027/08/16']) {
      expect(route(activeOn('ISOKAZE', date), 'HISHIURA', '14:19', 'KURI'), date).toBeTruthy()
      expect(route(activeOn('FERRY_DOZEN', date), 'BEPPU', '13:20', 'HISHIURA'), date).toBeTruthy()
    }
    for (const date of ['2027/08/09', '2027/08/17']) {
      expect(route(activeOn('ISOKAZE', date), 'HISHIURA', '14:25', 'BEPPU'), date).toBeTruthy()
      expect(route(activeOn('FERRY_DOZEN', date), 'BEPPU', '13:15', 'HISHIURA'), date).toBeTruthy()
    }
  })

  it('同じ公式便の区間だけを連結し、別の便の折返しには連結しない', () => {
    const byId = new Map(trips.map((trip: any) => [trip.trip_id, trip]))
    for (const [name, vessel] of Object.entries(source.vessels) as [string, any][]) {
      for (const schedule of vessel.schedules) {
        let id = schedule.first_trip_id
        for (const voyage of resolveVoyages(vessel.patterns, schedule.pattern_id)) {
          voyage.forEach((leg: string[], index: number) => {
            const trip: any = byId.get(String(id))
            expect([trip.departure, trip.departure_time, trip.arrival, trip.arrival_time]).toEqual(leg)
            expect(trip.name).toBe(name)
            expect(trip.next_id).toBe(index === voyage.length - 1 ? '' : String(id + 1))
            id++
          })
        }
      }
    }
    expect(route(activeOn('ISOKAZE', '2027/01/04'), 'HISHIURA', '8:34', 'KURI')?.next_id).toBe('')
  })

  it('対象外を保持し、再実行しても結果が変わらない', () => {
    const current = readJson('timetable.json')
    const result = updateKanko2027Timetable(current, source)
    const unrelated = (trip: any) => !['ISOKAZE', 'FERRY_DOZEN'].includes(trip.name)
      || trip.end_date.replaceAll('/', '-') < '2026-12-31'
      || trip.start_date.replaceAll('/', '-') > '2027-12-30'
    expect(result.trips.filter(unrelated)).toEqual(current.filter(unrelated))
    expect(updateKanko2027Timetable(result.trips, source).trips).toEqual(result.trips)
  })

  it('既存便が対象期間をまたぐ場合、黙って消去せずに停止する', () => {
    const crossing = [{ trip_id: '1', next_id: '', name: 'ISOKAZE', start_date: '2026/12/30', end_date: '2027/01/03' }]
    expect(() => updateKanko2027Timetable(crossing, source)).toThrow('既存便が更新範囲をまたいでいます')
  })

  it('期間の穴、時刻の逆転、誤った便の連結を検出する', () => {
    const invalidDate = structuredClone(source)
    invalidDate.vessels.ISOKAZE.schedules[1].start_date = '2027/01/05'
    expect(() => buildKanko2027Trips(invalidDate)).toThrow('運航期間に空白または重複')
    const invalidTime = structuredClone(source)
    invalidTime.vessels.ISOKAZE.patterns.regular.voyages[0][0][3] = '7:00'
    expect(() => buildKanko2027Trips(invalidTime)).toThrow('出発と到着の時刻が不正')
    const invalidPort = structuredClone(source)
    invalidPort.vessels.ISOKAZE.patterns.regular.voyages[0][1][0] = 'KURI'
    expect(() => buildKanko2027Trips(invalidPort)).toThrow('同一便の区間が連続しません')
  })
})
