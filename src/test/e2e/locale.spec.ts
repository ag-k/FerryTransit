import { expect, test, type Page } from '@playwright/test'
import { setupPublicPageStubs } from './utils/test-helpers'

const setupLocalePage = async (
  page: Page,
  languages: string[],
  saved?: { local?: 'ja' | 'en', cookie?: 'ja' | 'en' }
) => {
  await setupPublicPageStubs(page, { initializeLocale: false })
  await page.addInitScript(({ languages, saved }) => {
    Object.defineProperty(navigator, 'language', { value: languages[0], configurable: true })
    Object.defineProperty(navigator, 'languages', { value: languages, configurable: true })
    // Seed only once; subsequent navigation/reload must exercise real persistence.
    if (!sessionStorage.getItem('locale-test-seeded')) {
      if (saved?.local) localStorage.setItem('ferry-transit-locale', saved.local)
      if (saved?.cookie) document.cookie = `ferry-transit-locale=${saved.cookie}; path=/`
      sessionStorage.setItem('locale-test-seeded', 'true')
    }
  }, { languages, saved })
}

const expectHomeLocale = async (page: Page, locale: 'ja' | 'en') => {
  await expect(page).toHaveURL(locale === 'en' ? /\/en\/?$/ : /\/$/)
  await expect(page.getByLabel(locale === 'en' ? 'Date' : '出発日', { exact: true })).toBeVisible()
}

test.describe('初回言語と保存済み選択', () => {
  for (const { languages, expected } of [
    { languages: ['ja-JP', 'en-US'], expected: 'ja' },
    { languages: ['en-US', 'ja-JP'], expected: 'en' },
    { languages: ['zh-CN'], expected: 'en' },
    { languages: ['zh-TW', 'ja-JP'], expected: 'en' },
    { languages: ['es-ES', 'ja-JP'], expected: 'en' },
    { languages: ['fr-FR'], expected: 'en' }
  ] as const) {
    test(`第一優先 ${languages.join(', ')} は ${expected}`, async ({ page }) => {
      await setupLocalePage(page, [...languages])
      await page.goto('/')
      await expectHomeLocale(page, expected)
    })
  }

  for (const locale of ['ja', 'en'] as const) {
    test(`手動選択 ${locale} をリロードと新しいセッションで保持`, async ({ page, browser, browserName, baseURL }) => {
      const languages = locale === 'ja' ? ['es-ES'] : ['ja-JP']
      await setupLocalePage(page, languages)
      await page.goto('/')
      await expectHomeLocale(page, locale === 'ja' ? 'en' : 'ja')
      await page.getByRole('link', { name: locale === 'ja' ? 'Settings' : '設定', exact: true }).click()
      await page.locator('.language-selector').getByRole('button', {
        name: locale === 'ja' ? '日本語' : 'English', exact: true
      }).click()
      await expect(page).toHaveURL(locale === 'ja' ? /\/settings$/ : /\/en\/settings$/)
      expect(await page.evaluate(() => localStorage.getItem('ferry-transit-locale'))).toBe(locale)
      // WebKit rejects Secure cookies on the HTTP localhost test server.
      // Still verify localStorage persistence on every engine; verify the
      // Secure cookie where supported, without weakening production settings.
      if (browserName !== 'webkit' || new URL(page.url()).protocol === 'https:') {
        await expect.poll(async () => (await page.context().cookies()).find(c => c.name === 'ferry-transit-locale')?.value).toBe(locale)
      }
      await page.reload()
      await expect(page.locator('.language-selector')).toBeVisible()
      await page.goto('/')
      await expectHomeLocale(page, locale)
      await page.reload()
      await expectHomeLocale(page, locale)
      const restoredContext = await browser.newContext({
        baseURL,
        storageState: await page.context().storageState(),
        serviceWorkers: 'block'
      })
      try {
        const restoredPage = await restoredContext.newPage()
        await setupLocalePage(restoredPage, languages)
        await restoredPage.goto('/')
        await expectHomeLocale(restoredPage, locale)
      } finally {
        await restoredContext.close()
      }
    })
  }

  test('保存済み日本語はブラウザ英語と古い英語Cookieより優先', async ({ page }) => {
    await setupLocalePage(page, ['en-US'], { local: 'ja', cookie: 'en' })
    await page.goto('/')
    await expectHomeLocale(page, 'ja')
  })

  test('既存Cookieだけの英語選択を尊重', async ({ page }) => {
    await setupLocalePage(page, ['ja-JP'], { cookie: 'en' })
    await page.goto('/')
    await expectHomeLocale(page, 'en')
  })

  test('保存済み日本語でも明示された英語URLを尊重し手動設定は保持', async ({ page }) => {
    await setupLocalePage(page, ['ja-JP'], { local: 'ja', cookie: 'ja' })
    await page.goto('/en/settings')
    await expect(page).toHaveURL(/\/en\/settings$/)
    await expect(page.locator('.language-selector')).toContainText('Language')
    expect(await page.evaluate(() => localStorage.getItem('ferry-transit-locale'))).toBe('ja')
    await page.goto('/')
    await expectHomeLocale(page, 'ja')
  })

  test('保存済み英語でも日本語の直接URLを尊重', async ({ page }) => {
    await setupLocalePage(page, ['en-US'], { local: 'en', cookie: 'en' })
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/settings$/)
    await expect(page.locator('.language-selector')).toContainText('言語')
    await page.goto('/')
    await expectHomeLocale(page, 'en')
  })

  test('初回ルート転送でクエリとハッシュを保持', async ({ page }) => {
    await setupLocalePage(page, ['zh-CN', 'ja-JP'])
    await page.goto('/?from=locale-test#timetable')
    await expect(page).toHaveURL(/\/en\?from=locale-test#timetable$/)
    await expect(page.getByLabel('Date', { exact: true })).toBeVisible()
  })
})
