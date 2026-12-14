import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildTimetableCoverage } from '../../../../tools/oki-transport-dashboard/src/timetableCoverage.mjs'
import {
  updateOkiKisen2027Timetable,
  validateOkiKisen2027Source
} from '../../../../scripts/timetable/update-oki-kisen-2027.mjs'
import { buildOkiKisenTrips } from '../../../../scripts/timetable/update-oki-kisen-2026.mjs'

const readJson = (path: string) => JSON.parse(readFileSync(resolve(process.cwd(), path), 'utf8'))
const source = readJson('gtfs/raw/ferry/oki-kisen-2027.json')
const rootTrips = readJson('timetable.json') as any[]
const baseline = rootTrips.filter(trip => {
  const id = Number(trip.trip_id)
  return id < 20270001 || id > 20270101
})

const expectedPatterns: Record<string, string[]> = {
  okiWinter: [
    'FERRY_OKI HONDO_SHICHIRUI 9:00 SAIGO 11:25',
    'FERRY_OKI SAIGO 12:00 HISHIURA 13:10',
    'FERRY_OKI HISHIURA 13:30 BEPPU 13:45',
    'FERRY_OKI BEPPU 14:00 SAIGO 15:10',
    'FERRY_OKI SAIGO 15:40 HONDO_SHICHIRUI 18:05'
  ],
  okiRegular: [
    'FERRY_OKI HONDO_SHICHIRUI 9:00 SAIGO 11:25',
    'FERRY_OKI SAIGO 12:00 HISHIURA 13:10',
    'FERRY_OKI HISHIURA 13:30 BEPPU 13:45',
    'FERRY_OKI BEPPU 14:05 SAIGO 15:15',
    'FERRY_OKI SAIGO 15:55 HONDO_SHICHIRUI 18:20'
  ],
  okiSummer: [
    'FERRY_OKI HONDO_SHICHIRUI 9:00 SAIGO 11:25',
    'FERRY_OKI SAIGO 11:55 HONDO_SHICHIRUI 14:20',
    'FERRY_OKI HONDO_SHICHIRUI 14:45 SAIGO 17:10',
    'FERRY_OKI SAIGO 17:35 HONDO_SHICHIRUI 20:00'
  ],
  shirashimaRegular: [
    'FERRY_SHIRASHIMA SAIGO 8:30 HISHIURA 9:40',
    'FERRY_SHIRASHIMA HISHIURA 9:50 BEPPU 10:05',
    'FERRY_SHIRASHIMA BEPPU 10:20 KURI 10:50',
    'FERRY_SHIRASHIMA KURI 10:55 HONDO_SAKAIMINATO 13:20',
    'FERRY_SHIRASHIMA HONDO_SAKAIMINATO 14:10 KURI 16:35',
    'FERRY_SHIRASHIMA KURI 16:40 BEPPU 17:10',
    'FERRY_SHIRASHIMA BEPPU 17:20 SAIGO 18:35'
  ],
  shirashimaSummer: [
    'FERRY_SHIRASHIMA SAIGO 8:30 HISHIURA 9:40',
    'FERRY_SHIRASHIMA HISHIURA 9:50 BEPPU 10:05',
    'FERRY_SHIRASHIMA BEPPU 10:20 KURI 10:50',
    'FERRY_SHIRASHIMA KURI 10:55 HONDO_SAKAIMINATO 13:20',
    'FERRY_SHIRASHIMA HONDO_SAKAIMINATO 14:25 BEPPU 17:05',
    'FERRY_SHIRASHIMA BEPPU 17:15 SAIGO 18:30'
  ],
  kunigaSummer: [
    'FERRY_KUNIGA HONDO_SHICHIRUI 9:30 KURI 11:30',
    'FERRY_KUNIGA KURI 11:35 BEPPU 12:05',
    'FERRY_KUNIGA BEPPU 12:20 HISHIURA 12:40',
    'FERRY_KUNIGA HISHIURA 12:50 SAIGO 14:00',
    'FERRY_KUNIGA SAIGO 14:20 HISHIURA 15:30',
    'FERRY_KUNIGA HISHIURA 15:45 BEPPU 16:00',
    'FERRY_KUNIGA BEPPU 16:15 HONDO_SHICHIRUI 18:25'
  ],
  rainbowMarch: [
    'RAINBOWJET BEPPU 8:00 HISHIURA 8:10',
    'RAINBOWJET HISHIURA 8:14 SAIGO 8:45',
    'RAINBOWJET SAIGO 8:54 HONDO_SAKAIMINATO 10:17',
    'RAINBOWJET HONDO_SAKAIMINATO 16:10 SAIGO 17:33',
    'RAINBOWJET SAIGO 17:43 HISHIURA 18:14',
    'RAINBOWJET HISHIURA 18:17 BEPPU 18:27'
  ],
  rainbowRegular: [
    'RAINBOWJET BEPPU 8:00 HISHIURA 8:10',
    'RAINBOWJET HISHIURA 8:14 SAIGO 8:45',
    'RAINBOWJET SAIGO 8:54 HONDO_SHICHIRUI 10:03',
    'RAINBOWJET HONDO_SHICHIRUI 16:50 SAIGO 17:59',
    'RAINBOWJET SAIGO 18:09 HISHIURA 18:40',
    'RAINBOWJET HISHIURA 18:43 BEPPU 18:53'
  ],
  rainbowPeak: [
    'RAINBOWJET BEPPU 7:40 HISHIURA 7:50',
    'RAINBOWJET HISHIURA 7:54 SAIGO 8:25',
    'RAINBOWJET SAIGO 8:35 HONDO_SAKAIMINATO 9:58',
    'RAINBOWJET HONDO_SAKAIMINATO 12:00 SAIGO 13:23',
    'RAINBOWJET SAIGO 13:30 BEPPU 14:05',
    'RAINBOWJET BEPPU 14:12 HONDO_SHICHIRUI 15:12',
    'RAINBOWJET HONDO_SHICHIRUI 16:50 SAIGO 17:59',
    'RAINBOWJET SAIGO 18:09 HISHIURA 18:40',
    'RAINBOWJET HISHIURA 18:43 BEPPU 18:53'
  ],
  rainbowAutumn: [
    'RAINBOWJET BEPPU 8:00 HISHIURA 8:10',
    'RAINBOWJET HISHIURA 8:14 SAIGO 8:45',
    'RAINBOWJET SAIGO 8:54 HONDO_SHICHIRUI 10:03',
    'RAINBOWJET HONDO_SHICHIRUI 15:40 SAIGO 16:49',
    'RAINBOWJET SAIGO 16:59 HISHIURA 17:30',
    'RAINBOWJET HISHIURA 17:33 BEPPU 17:43'
  ],
  rainbowNovember: [
    'RAINBOWJET BEPPU 8:00 HISHIURA 8:10',
    'RAINBOWJET HISHIURA 8:14 SAIGO 8:45',
    'RAINBOWJET SAIGO 8:54 HONDO_SAKAIMINATO 10:17',
    'RAINBOWJET HONDO_SAKAIMINATO 15:10 SAIGO 16:33',
    'RAINBOWJET SAIGO 16:39 HISHIURA 17:10',
    'RAINBOWJET HISHIURA 17:13 BEPPU 17:23'
  ]
}

const expectedFor = (day: string): string[] => {
  const summer = day >= '2027/08/10' && day <= '2027/08/16'
  const result = [
    ...expectedPatterns[day < '2027/03/01' ? 'okiWinter' : summer ? 'okiSummer' : 'okiRegular'],
    ...expectedPatterns[summer ? 'shirashimaSummer' : 'shirashimaRegular'],
    ...(summer ? expectedPatterns.kunigaSummer : [])
  ]
  if (day >= '2027/03/01' && day <= '2027/03/31') result.push(...expectedPatterns.rainbowMarch)
  else if ((day >= '2027/05/01' && day <= '2027/05/05') || (day >= '2027/08/07' && day <= '2027/08/15')) result.push(...expectedPatterns.rainbowPeak)
  else if ((day >= '2027/04/01' && day <= '2027/08/31') && !(day >= '2027/05/24' && day <= '2027/05/28')) result.push(...expectedPatterns.rainbowRegular)
  else if (day >= '2027/09/01' && day <= '2027/10/31') result.push(...expectedPatterns.rainbowAutumn)
  else if (day >= '2027/11/01' && day <= '2027/11/30') result.push(...expectedPatterns.rainbowNovember)
  return result.sort()
}

const managed = new Set(['FERRY_OKI', 'FERRY_SHIRASHIMA', 'FERRY_KUNIGA', 'RAINBOWJET'])
const actualFor = (trips: any[], day: string) => trips
  .filter(trip => managed.has(trip.name) && trip.start_date <= day && day <= trip.end_date)
  .map(trip => [trip.name, trip.departure, trip.departure_time, trip.arrival, trip.arrival_time].join(' '))
  .sort()

describe('隠岐汽船2027年時刻表', () => {
  it('保存した公式PDFと出典ハッシュが一致する', () => {
    const pdf = readFileSync(resolve(process.cwd(), 'gtfs/pdf/ferry/oki-kisen-2027-202612.pdf'))
    expect(createHash('sha256').update(pdf).digest('hex')).toBe(source.source.sha256)
    expect(validateOkiKisen2027Source(source)).toHaveLength(16)
  })

  it('全日付・全区間をPDFどおりにし、既存データを保持する', () => {
    const result = updateOkiKisen2027Timetable(baseline, source)
    expect(result.added).toBe(101)
    expect(result.trips.slice(0, baseline.length)).toEqual(baseline.map(trip =>
      trip.trip_id === '985' ? { ...trip, next_id: '' } : trip
    ))
    for (let date = new Date(Date.UTC(2027, 0, 1)); date <= new Date(Date.UTC(2028, 1, 29)); date.setUTCDate(date.getUTCDate() + 1)) {
      const day = date.toISOString().slice(0, 10).replaceAll('-', '/')
      expect(actualFor(result.trips, day), day).toEqual(expectedFor(day))
    }
  })

  it('連続区間の参照を保ち、再実行しても重複しない', () => {
    const first = updateOkiKisen2027Timetable(baseline, source)
    const second = updateOkiKisen2027Timetable(first.trips, source)
    expect(second.added).toBe(0)
    expect(second.unchanged).toBe(101)
    expect(second.trips).toEqual(first.trips)
    const byId = new Map(first.trips.map(trip => [trip.trip_id, trip]))
    for (const trip of first.trips.slice(baseline.length)) {
      if (!trip.next_id) continue
      const next = byId.get(trip.next_id)
      expect(next).toMatchObject({ name: trip.name, start_date: trip.start_date, end_date: trip.end_date, departure: trip.arrival })
    }
  })

  it('本土到着で次便への参照を切り、既存データはその参照だけを修正する', () => {
    const legacyWinter = baseline.map(trip => trip.trip_id === '985' ? { ...trip, next_id: '986' } : trip)
    const legacyTrips = [...legacyWinter, ...buildOkiKisenTrips({ source: source.source, schedules: validateOkiKisen2027Source(source) }, 20270001)]
    const result = updateOkiKisen2027Timetable(legacyTrips, source)
    const changed = result.trips.filter((trip, index) => JSON.stringify(trip) !== JSON.stringify(legacyTrips[index]))
    expect(result.added).toBe(0)
    expect(result.updated).toBe(16)
    expect(changed).toHaveLength(16)
    for (const trip of changed) {
      const previous = legacyTrips.find(item => item.trip_id === trip.trip_id)
      expect(previous.next_id).not.toBe('')
      expect(['HONDO_SHICHIRUI', 'HONDO_SAKAIMINATO']).toContain(trip.arrival)
      expect(trip).toEqual({ ...previous, next_id: '' })
    }
    const next = updateOkiKisen2027Timetable(result.trips, source)
    expect(next.added).toBe(0)
    expect(next.updated).toBe(0)
    expect(next.trips).toEqual(result.trips)
  })

  it('追加期間の既存便やtrip_idの衝突がある場合は失敗する', () => {
    const conflictingTrip = { ...baseline[0], trip_id: '9999999', next_id: '', name: 'FERRY_OKI', start_date: '2027/06/01', end_date: '2027/06/01' }
    expect(() => updateOkiKisen2027Timetable([...baseline, conflictingTrip], source)).toThrow('追加期間に既存の隠岐汽船便')
    const conflictingId = { ...baseline[0], trip_id: '20270001', next_id: '' }
    expect(() => updateOkiKisen2027Timetable([...baseline, conflictingId], source)).toThrow('trip_idが既存データと競合')
  })

  it('既存バス検索の生成IDと衝突しない', () => {
    const configs = readJson('config/bus-feeds.json').feeds
    const { trips } = updateOkiKisen2027Timetable(baseline, source)
    const newIds = new Set(trips.slice(baseline.length).map(trip => Number(trip.trip_id)))
    for (const config of configs) {
      const feed = readJson(`gtfs/public-data/data/bus-search/${config.id}.json`)
      for (let index = 0; index < feed.trips.length; index++) {
        const stops = feed.trips[index].stops
        for (let origin = 0; origin < stops.length - 1; origin++) {
          for (let destination = origin + 1; destination < stops.length; destination++) {
            expect(newIds.has(config.tripIdBase + index * 1000 + origin * 100 + destination)).toBe(false)
          }
        }
      }
    }
  })

  it('既存の冬季便がPDFと異なる場合や不正な運航期間を拒否する', () => {
    const changedWinter = baseline.map(trip => trip.trip_id === '970' ? { ...trip, departure_time: '9:01' } : trip)
    expect(() => updateOkiKisen2027Timetable(changedWinter, source)).toThrow('既存の冬季便')
    const invalid = structuredClone(source)
    invalid.schedules[0].end_date = '2027/02/29'
    expect(() => validateOkiKisen2027Source(invalid)).toThrow('運航期間')
    const overlap = structuredClone(source)
    overlap.schedules[1].start_date = '2027/08/09'
    expect(() => validateOkiKisen2027Source(overlap)).toThrow('重複')
  })

  it('ダッシュボードの2027年カバレッジに反映され、休航日を空欄にする', () => {
    const { trips } = updateOkiKisen2027Timetable(baseline, source)
    const coverage = buildTimetableCoverage(trips, { year: 2027, now: new Date('2026-12-12T00:00:00+09:00') })
    const ferry = coverage.rows.find((row: any) => row.serviceId === 'FERRY_OKI')
    const rainbow = coverage.rows.find((row: any) => row.serviceId === 'RAINBOWJET')
    expect(ferry.availableDays).toBe(365)
    expect(rainbow.availableDays).toBe(270)
    const at = (date: string) => coverage.dates.findIndex((day: any) => day.ymd === date)
    for (const date of ['2027-05-23', '2027-05-29', '2027-11-30']) expect(rainbow.coverage[at(date)]).toBe('1')
    for (const date of ['2027-02-28', '2027-05-24', '2027-05-28', '2027-12-01']) expect(rainbow.coverage[at(date)]).toBe('0')
  })
})
