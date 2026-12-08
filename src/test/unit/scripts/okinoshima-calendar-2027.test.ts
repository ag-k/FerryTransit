import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'

const readCsv = (file: string) => Papa.parse<Record<string, string>>(
  readFileSync(resolve(process.cwd(), 'gtfs/current/bus/okinoshima', file), 'utf8'),
  { header: true, skipEmptyLines: true }
).data

describe('隠岐の島町内バスの2027年暫定ダイヤ', () => {
  it('全サービスを2027年末まで延長し、従来の曜日を維持する', () => {
    const calendar = readCsv('calendar.txt')
    expect(calendar).toHaveLength(6)
    expect(calendar.every(row => row.end_date === '20271231')).toBe(true)
    expect(calendar.find(row => row.service_id === 'town_tsudo_mon_thu')).toMatchObject({ monday: '1', tuesday: '0', thursday: '1' })
    expect(calendar.find(row => row.service_id === 'route_daily_except_new_year')).toMatchObject({ monday: '1', sunday: '1' })
  })

  it('2027年の三が日は公式特別ダイヤの便だけを運行する', () => {
    const calendar = readCsv('calendar.txt').find(row => row.service_id === 'route_new_year_2027')
    expect(calendar).toMatchObject({ monday: '0', tuesday: '0', wednesday: '0', thursday: '0', friday: '0', saturday: '0', sunday: '0' })
    const dates = readCsv('calendar_dates.txt').filter(row => row.service_id === 'route_new_year_2027')
    expect(dates.map(row => [row.date, row.exception_type])).toEqual([
      ['20270101', '1'], ['20270102', '1'], ['20270103', '1']
    ])
    const trips = readCsv('trips.txt').filter(row => row.service_id === 'route_new_year_2027')
    const times = readCsv('stop_times.txt')
    const departures = (route: string) => trips.filter(row => row.route_id === route)
      .map(row => times.find(time => time.trip_id === row.trip_id)?.departure_time)
      .sort()
    expect(departures('OKI_ICHIBATA_GOKA')).toEqual(['09:56:00', '12:28:00', '13:36:00', '14:58:00'])
    expect(departures('OKI_ICHIBATA_LOOP_LEFT')).toEqual(['11:52:00', '12:14:00', '13:01:00', '14:34:00'])
    expect(departures('OKI_ICHIBATA_LOOP_RIGHT')).toEqual(['09:20:00', '10:30:00', '10:45:00', '11:39:00', '14:13:00', '14:25:00'])
    expect(departures('OKI_ICHIBATA_OKI_HIGH')).toEqual([])
    expect(departures('OKI_ICHIBATA_SUISAN')).toEqual(['11:53:00'])
  })

  it('年始と診療所線の祝日・年末を運休日にする', () => {
    const exceptions = readCsv('calendar_dates.txt')
    const hasRemoval = (service: string, date: string) => exceptions.some(row => row.service_id === service && row.date === date && row.exception_type === '2')
    for (const service of ['route_daily_except_new_year', 'town_daily_except_new_year']) {
      for (const date of ['20270101', '20270102', '20270103']) expect(hasRemoval(service, date)).toBe(true)
      expect(hasRemoval(service, '20270104')).toBe(false)
    }
    for (const service of ['town_tsudo_mon_thu', 'town_takugi_tue_fri', 'town_utaki_wed']) {
      for (const date of ['20270111', '20270322', '20270505', '20271229', '20271230', '20271231']) expect(hasRemoval(service, date)).toBe(true)
      expect(hasRemoval(service, '20270104')).toBe(false)
    }
  })
})
