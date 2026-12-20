import { expect, test } from '@playwright/test'
import { setupPublicPageStubs } from './utils/test-helpers'

const station = 'BUS_HATSUMI_CONNECTION_sakaiminato_station'
const port = 'BUS_HATSUMI_CONNECTION_shichirui_port'

test('境港駅発の時刻表は高速船の整備期間で切り替わる', async ({ page }) => {
  await setupPublicPageStubs(page, { initialDeparture: station, initialArrival: port })
  await page.goto('/')
  const date = page.getByLabel('出発日', { exact: true })
  await date.fill('2027-05-23')
  const rows = page.getByRole('row').filter({ hasText: 'はつみ交通' })
  await expect(rows.filter({ hasText: '16:07' })).toContainText('16:22')
  await date.fill('2027-05-24')
  await expect(rows.filter({ hasText: '16:07' })).toHaveCount(0)
  await expect(rows.filter({ hasText: '08:24' })).toContainText('08:39')
  await expect(rows.filter({ hasText: '13:25' })).toContainText('13:40')
})

test('七類港発のお盆最終日は前日と異なるダイヤを表示する', async ({ page }) => {
  await setupPublicPageStubs(page, { initialDeparture: port, initialArrival: station })
  await page.goto('/')
  const date = page.getByLabel('出発日', { exact: true })
  const rows = page.getByRole('row').filter({ hasText: 'はつみ交通' })
  await date.fill('2027-08-15')
  await expect(rows.filter({ hasText: '15:14' })).toContainText('15:29')
  await date.fill('2027-08-16')
  await expect(rows.filter({ hasText: '15:14' })).toHaveCount(0)
  await expect(rows.filter({ hasText: '10:05' })).toContainText('10:20')
  await expect(rows.filter({ hasText: '20:05' })).toContainText('20:20')
})
