import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'
import { buildBusTripsForRoute } from '@/utils/gtfsBusTimetable'

const root = process.cwd()
const currentDir = resolve(root, 'gtfs/current/bus/chibu')
const originalDir = resolve(root, 'gtfs/raw/bus/chibu/2023-02-01')
const readCsv = (file: string) => Papa.parse<Record<string, string>>(
  readFileSync(resolve(currentDir, file), 'utf8'),
  { header: true, skipEmptyLines: true }
).data

describe('知夫村営バスの令和9年度暫定ダイヤ', () => {
  it('既存の便と停留所を維持し、運行期間を年度末まで延長する', () => {
    for (const file of ['routes.txt', 'stops.txt', 'trips.txt', 'stop_times.txt']) {
      expect(readFileSync(resolve(currentDir, file), 'utf8')).toBe(readFileSync(resolve(originalDir, file), 'utf8'))
    }
    expect(readCsv('calendar.txt')).toEqual([expect.objectContaining({
      service_id: 'weekday_except_holidays',
      monday: '1', tuesday: '1', wednesday: '1', thursday: '1', friday: '1',
      saturday: '0', sunday: '0', start_date: '20260101', end_date: '20280331'
    })])
    expect(readCsv('feed_info.txt')[0]).toMatchObject({
      feed_start_date: '20260101',
      feed_end_date: '20280331',
      feed_version: '20230201_20260101-20280331_assumed'
    })
  })

  it('祝日と暫定の盆・年末年始を運休にし、2026年の例外を変えない', () => {
    const dates = readCsv('calendar_dates.txt')
    const originalDates = Papa.parse<Record<string, string>>(
      readFileSync(resolve(originalDir, 'calendar_dates.txt'), 'utf8'),
      { header: true, skipEmptyLines: true }
    ).data
    expect(dates.filter(row => row.date.startsWith('2026'))).toEqual(originalDates)
    for (const date of [
      '20270101', '20270111', '20270211', '20270223', '20270322',
      '20270429', '20270503', '20270504', '20270505', '20270719',
      '20270811', '20270813', '20270816', '20270920', '20270923',
      '20271011', '20271103', '20271123', '20271229', '20271230',
      '20271231', '20280103', '20280110', '20280211', '20280223', '20280320'
    ]) {
      expect(dates, date).toContainEqual({ service_id: 'weekday_except_holidays', date, exception_type: '2' })
    }
  })

  it('検索用データで平日・運休日・適用期間の境界を正しく判定する', () => {
    const feed = JSON.parse(readFileSync(resolve(root, 'gtfs/public-data/data/bus-search/chibu.json'), 'utf8'))
    const search = (date: string) => buildBusTripsForRoute(
      feed, 'BUS_CHIBU_kuri_naikosen', 'BUS_CHIBU_nibu_bus', date
    )
    for (const date of ['2027-01-04', '2027-04-01', '2028-01-04', '2028-03-31']) {
      expect(search(date), date).toEqual([expect.objectContaining({ departureTime: '07:15', arrivalTime: '07:24' })])
    }
    for (const date of [
      '2027-01-01', '2027-04-03', '2027-05-04', '2027-08-13', '2027-08-16',
      '2027-12-29', '2028-01-03', '2028-03-20', '2028-04-03'
    ]) {
      expect(search(date), date).toHaveLength(0)
    }
  })
})
