import { expect, test } from '@playwright/test'
import { setupPublicPageStubs } from './utils/test-helpers'

test('豊田線は1月2日に運休し、1月3日から検索できる', async ({ page }) => {
  await setupPublicPageStubs(page, {
    initialDeparture: 'BUS_AMA_126_01',
    initialArrival: 'BUS_AMA_100_01'
  })
  await page.goto('/transit')
  await page.locator('input[type="time"]').fill('06:00')

  await page.locator('input[type="date"]').fill('2027-01-02')
  await page.getByTestId('transit-search-button').click()
  await expect(page.getByText('該当する経路が見つかりませんでした')).toBeVisible()
  await expect(page.getByTestId('transit-result-header')).toHaveCount(0)

  await page.locator('input[type="date"]').fill('2027-01-03')
  await page.getByTestId('transit-search-button').click()
  const firstResult = page.getByTestId('transit-result-header').first()
  await expect(firstResult).toBeVisible()
  await expect(firstResult).toContainText('08:10')
  await expect(firstResult).toContainText('08:33')
  await expect(page.getByRole('link', { name: '海士町路線バス' }).first()).toBeVisible()
})
