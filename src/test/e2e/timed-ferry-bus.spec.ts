import { expect, test } from '@playwright/test'
import { setupPublicPageStubs } from './utils/test-helpers'

const pier = 'BUS_HATSUMI_CONNECTION_shichirui_port'
const station = 'BUS_HATSUMI_CONNECTION_sakaiminato_station'

test('七類港で高速船到着2分後のはつみ交通に乗り継げる', async ({ page }) => {
  await setupPublicPageStubs(page, {
    initialDeparture: 'SAIGO',
    initialArrival: station,
    timetableOverride: [{
      trip_id: '99123', start_date: '2027-07-12', end_date: '2027-07-12', name: 'RAINBOWJET',
      departure: 'SAIGO', departure_time: '08:54', arrival: 'HONDO_SHICHIRUI',
      arrival_time: '10:03', next_id: null, status: '0',
    }],
    busSearchOverrides: {
      'hatsumi_bus_connection.json': {
        version: 1, feedId: 'hatsumi_bus_connection', generatedAt: '2027-07-12T00:00:00.000Z',
        operatorId: 'HATSUMI_BUS', townLabelKey: 'MAINLAND', tripName: 'HATSUMI_BUS_CONNECTION', fare: 500,
        routes: { connection: { shortName: '七類・境港線', longName: '隠岐汽船連絡バス' } },
        stops: [[pier, '七類港', 35.57, 133.23], [station, '境港駅', 35.54, 133.22]],
        services: {
          day: { startDate: '2027-07-12', endDate: '2027-07-12', activeDays: [0, 1, 2, 3, 4, 5, 6], addedDates: [], removedDates: [] }
        },
        trips: [{
          tripId: 'TIMED_1005', routeId: 'connection', serviceId: 'day', headsign: '境港駅',
          stops: [[pier, '10:05', '10:05'], [station, '10:20', '10:20']]
        }],
        departuresByStop: { [pier]: [[0, 0]] }
      }
    }
  })
  await page.goto('/transit')
  await page.locator('input[type="date"]').fill('2027-07-12')
  await page.locator('input[type="time"]').fill('08:00')
  await page.getByTestId('transit-search-button').click()
  const result = page.getByTestId('transit-result-card').filter({ hasText: /8:54.*10:20/ }).first()
  await expect(result).toBeVisible()
  await expect(result).toContainText('10:03')
  await expect(result).toContainText('10:05')
  await expect(result).toContainText('レインボージェット')
})
