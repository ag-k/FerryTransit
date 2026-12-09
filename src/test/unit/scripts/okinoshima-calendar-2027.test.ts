import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'
import { buildBusTripsForRoute } from '@/utils/gtfsBusTimetable'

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

  it('年始の路線間移動は隠岐病院で別便に乗り換える', () => {
    const feed = JSON.parse(readFileSync(resolve(process.cwd(), 'gtfs/public-data/data/bus-search/okinoshima.json'), 'utf8'))
    const cases = [
      ['fukuura', 'port_mae', '09:56', '10:30', '10:39'],
      ['iibi', 'port_mae', '09:54', '10:45', '10:54'],
      ['iibi', 'port_mae', '13:34', '14:25', '14:34'],
      ['port_mae', 'iibi', '12:10', '12:22', '13:13'],
      ['port_mae', 'tsuma_mukoyama', '12:18', '12:30', '13:10'],
      ['port_mae', 'tsuma_mukoyama', '14:52', '15:04', '15:44'],
      ['nishinaka_iriguchi', 'igo', '12:15', '12:25', '12:58']
    ]
    for (const date of ['2027-01-01', '2027-01-02', '2027-01-03']) {
      for (const [from, to, departure, transfer, arrival] of cases) {
        const a = `BUS_OKINOSHIMA_${from}`
        const b = 'BUS_OKINOSHIMA_oki_hospital'
        const c = `BUS_OKINOSHIMA_${to}`
        const first = buildBusTripsForRoute(feed, a, b, date).filter(trip => trip.departureTime === departure && trip.arrivalTime === transfer)
        const second = buildBusTripsForRoute(feed, b, c, date).filter(trip => trip.departureTime === transfer && trip.arrivalTime === arrival)
        const direct = buildBusTripsForRoute(feed, a, c, date).filter(trip => trip.departureTime === departure && trip.arrivalTime === arrival)
        expect(first, `${date} ${from} -> hospital`).toHaveLength(1)
        expect(second, `${date} hospital -> ${to}`).toHaveLength(1)
        expect(first[0].tripId).not.toBe(second[0].tripId)
        expect(direct, `${date} ${from} -> ${to}`).toHaveLength(0)
      }
    }
    const followingDay = buildBusTripsForRoute(feed, 'BUS_OKINOSHIMA_port_mae', 'BUS_OKINOSHIMA_tsuma_mukoyama', '2027-01-04')
    expect(followingDay.some(trip => trip.departureTime === '12:18' && trip.arrivalTime === '13:10')).toBe(false)
  })

  it('年始の各停留所間検索で異なる便に同じ検索用IDを割り当てない', () => {
    const feed = JSON.parse(readFileSync(resolve(process.cwd(), 'gtfs/public-data/data/bus-search/okinoshima.json'), 'utf8'))
    const pairs = new Set<string>()
    for (const trip of feed.trips.filter((item: { serviceId: string }) => item.serviceId === 'route_new_year_2027')) {
      for (let from = 0; from < trip.stops.length; from++) {
        for (let to = from + 1; to < trip.stops.length; to++) {
          if (trip.stops[from][0] !== trip.stops[to][0]) pairs.add(`${trip.stops[from][0]}|${trip.stops[to][0]}`)
        }
      }
    }
    const ids = new Map<number, string>()
    for (const pair of pairs) {
      const [from, to] = pair.split('|')
      const trips = buildBusTripsForRoute(feed, from, to, '2027-01-01')
      expect(new Set(trips.map(trip => trip.tripId)).size, pair).toBe(trips.length)
      for (const trip of trips) {
        const key = `${pair}|${trip.departureTime}|${trip.arrivalTime}|${trip.vehicleId}`
        const previous = ids.get(trip.tripId)
        expect(previous === undefined || previous === key, `検索用ID ${trip.tripId}: ${previous} / ${key}`).toBe(true)
        ids.set(trip.tripId, key)
      }
    }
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
