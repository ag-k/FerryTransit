import { expect, test } from '@playwright/test'
import { setupPublicPageStubs } from './utils/test-helpers'

for (const language of ['ja', 'en'] as const) {
  test(`${language}: 隠岐病院での同時刻乗り換えと乗継運賃を表示する`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setupPublicPageStubs(page, {
      initialDeparture: 'BUS_OKINOSHIMA_port_mae',
      initialArrival: 'BUS_OKINOSHIMA_tsuma_mukoyama',
      language
    })
    await page.goto(language === 'ja' ? '/transit' : '/en/transit')
    await page.locator('input[type="date"]').fill('2027-01-01')
    await page.locator('input[type="time"]').fill('12:00')
    await page.getByTestId('transit-search-button').click()

    const header = page.getByTestId('transit-result-header').filter({ hasText: '12:18→13:10' })
    await expect(header).toBeVisible()
    await expect(header.getByTestId('transit-route-fare')).toContainText(language === 'ja' ? '最大¥500' : 'Up to ¥500')
    const afternoonHeader = page.getByTestId('transit-result-header').filter({ hasText: '14:52→15:44' })
    await expect(afternoonHeader).toBeVisible()
    await expect(afternoonHeader.getByTestId('transit-route-fare')).toContainText(language === 'ja' ? '最大¥500' : 'Up to ¥500')
    const earlierAfternoonHeader = page.getByTestId('transit-result-header').filter({ hasText: '14:26→15:44' })
    await expect(earlierAfternoonHeader).toHaveCount(1)
    await expect(earlierAfternoonHeader.getByTestId('transit-route-fare')).toContainText(language === 'ja' ? '最大¥500' : 'Up to ¥500')
    const earlierAfternoonCard = page.getByTestId('transit-result-card').filter({ has: earlierAfternoonHeader })
    await expect(earlierAfternoonCard.getByTestId('oki-transfer-ticket-note').first()).toBeVisible()
    await expect(page.getByTestId('oki-transfer-ticket-note').filter({ hasText: language === 'ja' ? '乗継券' : 'transfer ticket' }).first()).toBeVisible()
    await expect(page.getByTestId('oki-transfer-zero-wait-note').filter({ hasText: language === 'ja' ? '0分' : 'zero minutes' }).first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    const card = page.getByTestId('transit-result-card').filter({ has: header })
    await card.getByTitle(language === 'ja' ? 'マップで表示' : 'Show on Map').click()
    const modal = page.getByRole('dialog')
    await expect(modal).toContainText(language === 'ja' ? '最大¥500' : 'Up to ¥500')
    await expect(modal).toContainText(language === 'ja' ? '乗継券' : 'transfer ticket')
  })
}
