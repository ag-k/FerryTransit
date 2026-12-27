import { expect, test } from '@playwright/test'
import { setupPublicPageStubs } from './utils/test-helpers'

test('起動時のHTMLは既定の表示言語を宣言する', async ({ request }) => {
  const response = await request.get('/')

  expect(response.ok()).toBe(true)
  expect(await response.text()).toMatch(/<html\b[^>]*\blang=["']ja["']/i)
})

test('読み上げ用の言語が直リンク、言語切替、再読み込みに追従する', async ({ page }) => {
  await setupPublicPageStubs(page, { initializeLocale: false })
  await page.goto('/en/settings')

  const languageSelector = page.locator('.language-selector')
  const documentRoot = page.locator('html')
  await expect(languageSelector).toContainText('Language')
  await expect(documentRoot).toHaveAttribute('lang', 'en')

  await languageSelector.getByRole('button', { name: '日本語', exact: true }).click()
  await expect(languageSelector).toContainText('言語')
  await expect(documentRoot).toHaveAttribute('lang', 'ja')

  await languageSelector.getByRole('button', { name: 'English', exact: true }).click()
  await expect(documentRoot).toHaveAttribute('lang', 'en')
  await page.reload()
  await expect(languageSelector).toContainText('Language')
  await expect(documentRoot).toHaveAttribute('lang', 'en')
})
