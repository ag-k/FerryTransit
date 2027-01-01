import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import Papa from 'papaparse'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isTripActiveOnDate, loadAmaBusTimetable, toAmaBusStopCode } from '@/utils/gtfsBusTimetable'

type CalendarException = { service_id: string, date: string, exception_type: string }

function readExceptions(directory: string): CalendarException[] {
  return Papa.parse<CalendarException>(readFileSync(join(directory, 'calendar_dates.txt'), 'utf8'), {
    header: true,
    skipEmptyLines: true
  }).data
}

describe('海士町 豊田線の2027年始運休', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('公式PDFからの元データに豊田線1月2日の運休だけを追加する', () => {
    const original = readExceptions('gtfs/raw/bus/ama/2026-12-21')
    const current = readExceptions('gtfs/current/bus/ama')
    const expected = { service_id: 'R9_TOYODA_NORMAL_01_holiday', date: '20270102', exception_type: '2' }

    expect(current).toEqual([...original, expected])
    expect(readExceptions('gtfs/raw/bus/ama/2026-12-31')).toEqual(current)
  })

  it('フルGTFSと軽量検索データに同じ運休例外を含める', () => {
    const rows = JSON.parse(readFileSync('gtfs/public-data/data/gtfs/bus/ama/calendarDates.json', 'utf8'))
    const feed = JSON.parse(readFileSync('gtfs/public-data/data/bus-search/ama.json', 'utf8'))
    expect(rows.filter((row: CalendarException) => row.date === '20270102')).toEqual([
      { service_id: 'R9_TOYODA_NORMAL_01_holiday', date: '20270102', exception_type: '2' }
    ])
    expect(feed.services.R9_TOYODA_NORMAL_01_holiday.removedDates).toContain('2027-01-02')
    expect(feed.services.R9_AMA_WINTER_01_holiday.removedDates).not.toContain('2027-01-02')
    expect(feed.source.serviceExceptions).toEqual([
      expect.objectContaining({
        serviceId: 'R9_TOYODA_NORMAL_01_holiday',
        date: '20270102',
        sourceUrl: 'https://plus.sugumail.com/usr/shimane-ama/doc/1428462'
      })
    ])
  })

  it('発表日時と出典を例外情報に保持する', () => {
    const info = JSON.parse(readFileSync('gtfs/current/bus/ama/source_info.json', 'utf8'))
    expect(info.convertedAt).toBe('2027-01-01T05:25:57Z')
    expect(info.serviceExceptions).toEqual([
      expect.objectContaining({
        serviceId: 'R9_TOYODA_NORMAL_01_holiday',
        date: '20270102',
        exceptionType: '2',
        announcedAt: '2026-12-31T18:29:00+09:00',
        sourceUrl: 'https://plus.sugumail.com/usr/shimane-ama/doc/1428462',
        confirmedAt: '2027-01-01T06:39:00+09:00',
        confirmationUrl: 'https://plus.sugumail.com/usr/shimane-ama/doc/1428769'
      })
    ])
  })

  it('フルGTFSから生成した便にも1月2日の運休を適用する', async () => {
    vi.stubGlobal('fetch', vi.fn((input: string | URL | Request) => {
      const fileName = decodeURIComponent(String(input)).split('?')[0]!.split('/').at(-1)!
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(JSON.parse(readFileSync(join('gtfs/public-data/data/gtfs/bus/ama', fileName), 'utf8')))
      } as Response)
    }))
    const data = await loadAmaBusTimetable()
    const between = (from: string, to: string, date: string) => data.trips.filter(trip =>
      trip.departure === toAmaBusStopCode(`${from}_01`) &&
      trip.arrival === toAmaBusStopCode(`${to}_01`) &&
      isTripActiveOnDate(trip, new Date(`${date}T00:00:00Z`), date)
    )

    expect(between('126', '100', '2027-01-02')).toHaveLength(0)
    expect(between('126', '100', '2027-01-03').length).toBeGreaterThan(0)
    expect(between('126', '206', '2027-01-02').length).toBeGreaterThan(0)
  })
})
