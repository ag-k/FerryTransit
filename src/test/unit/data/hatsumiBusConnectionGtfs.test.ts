import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import Papa from 'papaparse'
import { buildBusTripsForRoute, type BusSearchFeed } from '@/utils/gtfsBusTimetable'

const feed = JSON.parse(readFileSync(resolve(
  process.cwd(),
  'gtfs/public-data/data/bus-search/hatsumi_bus_connection.json'
), 'utf8')) as BusSearchFeed

function departures(serviceId: string) {
  return feed.trips
    .filter(trip => trip.serviceId === serviceId)
    .map(trip => trip.stops[0][1])
    .sort()
}

describe('はつみ交通・隠岐汽船連絡バスGTFS', () => {
  it.each([
    ['service_hatsumi_20260608_20260807', ['08:24', '10:05', '13:25', '16:07', '18:10']],
    ['service_hatsumi_20260808_20260816', ['08:24', '10:00', '13:25', '14:04', '14:25', '15:14', '16:07', '18:30', '20:05']],
    ['service_hatsumi_20260817_20260831', ['08:24', '10:05', '13:25', '16:07', '18:10']],
    ['service_hatsumi_20260901_20261031', ['08:24', '10:05', '13:25', '15:02', '18:10']],
    ['service_hatsumi_20261101_20261130', ['08:24', '10:19', '13:25', '18:10']],
    ['service_hatsumi_20261201_20261231', ['08:24', '13:25', '18:10']]
  ])('%s は2026年6月8日版公式PDFと一致する', (serviceId, expected) => {
    expect(departures(serviceId)).toEqual(expected)
  })

  it('20期間102便を500円のはつみ交通便として収録する', () => {
    expect(Object.keys(feed.services)).toHaveLength(20)
    expect(feed.trips).toHaveLength(102)
    expect(feed.operatorId).toBe('HATSUMI_BUS')
    expect(feed.tripName).toBe('HATSUMI_BUS_CONNECTION')
    expect(feed.fare).toBe(500)
  })

  it('2026年のサービス・便・停留所時刻を維持する', () => {
    const oldDir = 'gtfs/raw/bus/hatsumi_bus_connection/2026-06-08'
    const currentDir = 'gtfs/current/bus/hatsumi_bus_connection'
    const read = (dir: string, name: string) => Papa.parse<Record<string, string>>(
      readFileSync(resolve(dir, `${name}.txt`), 'utf8'), { header: true, skipEmptyLines: true }
    ).data
    const oldCalendar = read(oldDir, 'calendar')
    const oldTrips = read(oldDir, 'trips')
    const oldIds = new Set(oldTrips.map(trip => trip.trip_id))
    expect(read(currentDir, 'calendar').filter(row => row.end_date! <= '20261231')).toEqual(oldCalendar)
    expect(read(currentDir, 'trips').filter(row => oldIds.has(row.trip_id))).toEqual(oldTrips)
    expect(read(currentDir, 'stop_times').filter(row => oldIds.has(row.trip_id))).toEqual(read(oldDir, 'stop_times'))
  })

  it('新旧の公式資料を出典として保持し、2027年PDFのハッシュを検証する', () => {
    const info = JSON.parse(readFileSync(resolve('gtfs/current/bus/hatsumi_bus_connection/source_info.json'), 'utf8'))
    const document = info.documents.find((item: { id: string }) => item.id === 'hatsumi-connection-20270101')
    expect(info.documents.map((item: { id: string }) => item.id)).toEqual([
      'hatsumi-connection-20260608', 'hatsumi-connection-20270101'
    ])
    expect(document.url).toBe('https://okikouiki.jp/wp/wp-content/uploads/2026/12/2027timetable_1-12.pdf')
    expect(createHash('sha256').update(readFileSync(resolve(document.file))).digest('hex')).toBe(document.sha256)
  })

  it('お盆と秋季の便に対応する接続船情報を保持する', () => {
    const trips = JSON.parse(readFileSync(resolve('gtfs/public-data/data/gtfs/bus/hatsumi_bus_connection/trips.json'), 'utf8'))
    const obon = trips.find((trip: { tripId: string }) => trip.tripId.startsWith('HATSUMI_20270810_SAKAIMINATO_SHICHIRUI_0824_'))
    const autumn = trips.find((trip: { tripId: string }) => trip.tripId.startsWith('HATSUMI_20270901_SAKAIMINATO_SHICHIRUI_1457_'))
    expect(obon.jpTripDesc).toBe('接続船: 七類発 9:00 / 9:30 フェリー')
    expect(autumn.jpTripDesc).toBe('接続船: 七類発 15:40 高速船')
  })

  it('通常期の七類港―境港駅直行便を両方向で検索できる', () => {
    const sakaiminato = 'BUS_HATSUMI_CONNECTION_sakaiminato_station'
    const shichirui = 'BUS_HATSUMI_CONNECTION_shichirui_port'

    const toShichirui = buildBusTripsForRoute(feed, sakaiminato, shichirui, '2026-07-31')
    const toSakaiminato = buildBusTripsForRoute(feed, shichirui, sakaiminato, '2026-07-31')

    expect(toShichirui.map(trip => [trip.departureTime, trip.arrivalTime])).toEqual([
      ['08:24', '08:39'],
      ['16:07', '16:22'],
      ['13:25', '13:40']
    ])
    expect(toSakaiminato.map(trip => [trip.departureTime, trip.arrivalTime])).toEqual([
      ['10:05', '10:20'],
      ['18:10', '18:25']
    ])
    expect([...toShichirui, ...toSakaiminato]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'HATSUMI_BUS_CONNECTION',
          operatorId: 'HATSUMI_BUS',
          price: 500
        })
      ])
    )
  })

  it('適用開始日前には便を返さない', () => {
    expect(buildBusTripsForRoute(
      feed,
      'BUS_HATSUMI_CONNECTION_sakaiminato_station',
      'BUS_HATSUMI_CONNECTION_shichirui_port',
      '2026-06-07'
    )).toEqual([])
  })

  it.each([
    ['2026-06-08', 5],
    ['2026-08-07', 5],
    ['2026-08-08', 9],
    ['2026-08-16', 9],
    ['2026-08-17', 5],
    ['2026-08-31', 5],
    ['2026-09-01', 5],
    ['2026-10-31', 5],
    ['2026-11-01', 4],
    ['2026-11-30', 4],
    ['2026-12-01', 3],
    ['2026-12-31', 3],
    ['2027-01-01', 3], ['2027-01-04', 3], ['2027-02-28', 3],
    ['2027-03-01', 4], ['2027-03-31', 4], ['2027-04-01', 5],
    ['2027-05-23', 5], ['2027-05-24', 3], ['2027-05-28', 3], ['2027-05-29', 5],
    ['2027-08-09', 6], ['2027-08-10', 9], ['2027-08-15', 9], ['2027-08-16', 8], ['2027-08-17', 5],
    ['2027-08-31', 5], ['2027-09-01', 5], ['2027-11-30', 4], ['2027-12-01', 3], ['2027-12-31', 3], ['2028-01-01', 0]
  ])('%s は適用期間どおりの便数を返す', (date, expected) => {
    const sakaiminato = 'BUS_HATSUMI_CONNECTION_sakaiminato_station'
    const shichirui = 'BUS_HATSUMI_CONNECTION_shichirui_port'
    const trips = [
      ...buildBusTripsForRoute(feed, sakaiminato, shichirui, date),
      ...buildBusTripsForRoute(feed, shichirui, sakaiminato, date)
    ]

    expect(trips).toHaveLength(expected)
  })
  it('2027年の全365日で延べ1609便を返し、年始の往復と年末の夕方便が一致する', () => {
    const station = 'BUS_HATSUMI_CONNECTION_sakaiminato_station'
    const port = 'BUS_HATSUMI_CONNECTION_shichirui_port'
    const trips = (from: string, to: string, day: string) =>
      buildBusTripsForRoute(feed, from, to, day).map(trip => [trip.departureTime, trip.arrivalTime])
    let total = 0
    for (let i = 0; i < 365; i++) {
      const day = new Date(Date.UTC(2027, 0, i + 1)).toISOString().slice(0, 10)
      const outbound = trips(station, port, day)
      const inbound = trips(port, station, day)
      expect(outbound, day).toEqual(expect.arrayContaining([['08:24', '08:39'], ['13:25', '13:40']]))
      expect(new Set([...outbound, ...inbound].map(pair => pair.join('-'))).size, day).toBe(outbound.length + inbound.length)
      total += outbound.length + inbound.length
    }
    for (const day of ['2027-01-01', '2027-01-04', '2027-02-28']) {
      expect(trips(station, port, day)).toEqual([['08:24', '08:39'], ['13:25', '13:40']])
      expect(trips(port, station, day)).toEqual([['18:10', '18:25']])
    }
    expect(trips(port, station, '2027-12-31')).toEqual([['18:25', '18:40']])
    expect(total).toBe(1609)
  })

  it('2027年の毎日について公式PDFどおりの発着時刻を返す', () => {
    const sakaiminato = 'BUS_HATSUMI_CONNECTION_sakaiminato_station'
    const shichirui = 'BUS_HATSUMI_CONNECTION_shichirui_port'
    const winter = { toPort: ['08:24-08:39', '13:25-13:40'], toStation: ['18:10-18:25'] }
    const shoulder = { toPort: ['08:24-08:39', '10:19-10:34', '13:25-13:40'], toStation: ['18:25-18:40'] }
    const normal = { toPort: ['08:24-08:39', '13:25-13:40', '16:07-16:22'], toStation: ['10:05-10:20', '18:25-18:40'] }
    const holiday = { toPort: ['08:24-08:39', '10:00-10:15', '13:25-13:40', '16:07-16:22'], toStation: ['15:14-15:29', '18:25-18:40'] }
    const maintenance = { toPort: ['08:24-08:39', '13:25-13:40'], toStation: ['18:25-18:40'] }
    const obon = { toPort: ['08:24-08:39', '10:00-10:15', '13:25-13:40', '14:04-14:19', '16:07-16:22'], toStation: ['14:25-14:40', '15:14-15:29', '18:30-18:45', '20:05-20:20'] }
    const obonLastDay = { toPort: ['08:24-08:39', '13:25-13:40', '14:04-14:19', '16:07-16:22'], toStation: ['10:05-10:20', '14:25-14:40', '18:30-18:45', '20:05-20:20'] }
    const autumn = { toPort: ['08:24-08:39', '13:25-13:40', '14:57-15:12'], toStation: ['10:05-10:20', '18:25-18:40'] }
    const periods = [
      ['2027-01-01', '2027-02-28', winter],
      ['2027-03-01', '2027-03-31', shoulder],
      ['2027-04-01', '2027-04-30', normal],
      ['2027-05-01', '2027-05-05', holiday],
      ['2027-05-06', '2027-05-23', normal],
      ['2027-05-24', '2027-05-28', maintenance],
      ['2027-05-29', '2027-08-06', normal],
      ['2027-08-07', '2027-08-09', holiday],
      ['2027-08-10', '2027-08-15', obon],
      ['2027-08-16', '2027-08-16', obonLastDay],
      ['2027-08-17', '2027-08-31', normal],
      ['2027-09-01', '2027-10-31', autumn],
      ['2027-11-01', '2027-11-30', shoulder],
      ['2027-12-01', '2027-12-31', maintenance]
    ] as const

    for (let day = new Date('2027-01-01T00:00:00Z'); day.getUTCFullYear() === 2027; day.setUTCDate(day.getUTCDate() + 1)) {
      const date = day.toISOString().slice(0, 10)
      const matching = periods.filter(([start, end]) => start <= date && date <= end)
      expect(matching, date).toHaveLength(1)
      const expected = matching[0]![2]
      const times = (from: string, to: string) => buildBusTripsForRoute(feed, from, to, date)
        .map(trip => `${trip.departureTime}-${trip.arrivalTime}`).sort()
      expect(times(sakaiminato, shichirui), date).toEqual(expected.toPort)
      expect(times(shichirui, sakaiminato), date).toEqual(expected.toStation)
    }
  })
})
