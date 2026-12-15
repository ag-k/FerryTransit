import { expect, test } from '@playwright/test'
import { setupPublicPageStubs } from './utils/test-helpers'

test.describe('トップページ', () => {
  test.afterEach(async ({ page }) => {
    // WebKitがNuxtLinkの可視範囲プリフェッチを完了してからページを閉じる。
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1000)
  })

  test('広告配信 API は外部通信せず空応答を返す', async ({ page }) => {
    await setupPublicPageStubs(page)
    await page.goto('/')
    const status = await page.evaluate(async () => {
      const response = await fetch('https://ad-test.invalid/api/ads/deliver?slotId=test')
      return response.status
    })
    expect(status).toBe(204)
  })

  for (const { language, path, label } of [
    { language: 'ja', path: '/', label: '出発日' },
    { language: 'en', path: '/en', label: 'Date' }
  ] as const) {
    test(`時刻表の日付入力に読み上げ用の名前がある (${language})`, async ({ page }) => {
      await setupPublicPageStubs(page, { language })
      await page.goto(path)
      await expect(page.getByLabel(label, { exact: true })).toBeVisible()
    })
  }

  test('港選択モーダル内でキーボードのフォーカスを保持する', async ({ page }) => {
    await setupPublicPageStubs(page)
    await page.goto('/')
    const opener = page.getByRole('button', { name: '出発地', exact: true })
    await opener.focus()
    await opener.press('Enter')
    const dialog = page.getByTestId('port-selector-modal')
    await expect(dialog).toHaveAttribute('role', 'dialog')
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(dialog.getByRole('button', { name: '閉じる' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
  })

  test('お気に入りの削除確認をキーボードでキャンセルできる', async ({ page }) => {
    await setupPublicPageStubs(page, { initialDeparture: 'HONDO_SHICHIRUI', initialArrival: 'SAIGO' })
    await page.goto('/')
    await page.getByRole('button', { name: 'お気に入りに追加' }).click()
    await page.goto('/favorites')
    const opener = page.getByRole('button', { name: '削除', exact: true }).first()
    await opener.focus()
    await opener.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'お気に入りの削除' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'キャンセル' })).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
    await expect(page.getByText('七類', { exact: true })).toBeVisible()
  })

  test('バスの出発地・目的地選択にはバス停だけを表示する', async ({ page }) => {
    await setupPublicPageStubs(page)
    await page.goto('/')

    await page.getByRole('tab', { name: 'バス', exact: true }).click()
    const endpoints = page.getByTestId('route-endpoints-selector')
    await endpoints.getByRole('button', { name: '出発地', exact: true }).click()

    const modal = page.getByTestId('port-selector-modal')
    await expect(modal).toBeVisible()
    await expect(modal.getByTestId('port-section-busStops')).toBeVisible()
    await expect(modal.getByTestId('port-section-mainland')).toHaveCount(0)
    await expect(modal.getByTestId('port-section-dozen')).toHaveCount(0)
    await expect(modal.getByTestId('port-section-dogo')).toHaveCount(0)
    await expect(modal.getByTestId('port-section-airports')).toHaveCount(0)

    await modal.getByRole('button', { name: /閉じる|Close/ }).click()
    await endpoints.getByRole('button', { name: '目的地', exact: true }).click()
    await expect(modal).toBeVisible()
    await expect(modal.getByTestId('port-section-busStops')).toBeVisible()
    await expect(modal.getByTestId('port-section-mainland')).toHaveCount(0)
    await expect(modal.getByTestId('port-section-airports')).toHaveCount(0)
  })

  test('港を選択すると時刻表が表示される', async ({ page }) => {
    await setupPublicPageStubs(page, { initialDeparture: 'HONDO_SHICHIRUI', initialArrival: 'SAIGO' })
    await page.goto('/')

    await expect(page.getByRole('heading', { level: 2, name: /時刻表|Timetable/ })).toBeVisible()

    // fixtures の運航期間が 2025 年なので、日付を範囲内に合わせる
    await page.locator('input[type="date"]').fill('2025-01-07')

    await expect(page.getByRole('table')).toBeVisible()
    const ferryRow = page.getByRole('row', { name: /フェリーおき|Ferry Oki/ })
    await expect(ferryRow).toBeVisible()
    await expect(ferryRow).toContainText(/09:00/)
    await expect(ferryRow).toContainText(/11:25/)
  })

  test('運航状況APIの失敗時も警告と時刻表を表示する', async ({ page }) => {
    await setupPublicPageStubs(page, {
      initialDeparture: 'HONDO_SHICHIRUI',
      initialArrival: 'SAIGO',
      statusUnavailable: true
    })
    await page.goto('/')
    await page.locator('input[type="date"]').fill('2025-01-07')

    await expect(page.locator('[data-test="timetable-status-warning"]')).toContainText('運航状況')
    const ferryRow = page.getByRole('row', { name: /フェリーおき/ })
    await expect(ferryRow).toBeVisible()
    await expect(ferryRow).toContainText('09:00')
    await expect(ferryRow).toContainText('11:25')
  })

  test('ルート入れ替えボタンで出発地と到着地が入れ替わる', async ({ page }) => {
    await setupPublicPageStubs(page, { initialDeparture: 'HONDO_SHICHIRUI', initialArrival: 'SAIGO' })
    await page.goto('/')

    await page.getByRole('button', { name: /出発地と到着地を入れ替え|Reverse route/ }).click()

    const endpoints = page.getByTestId('route-endpoints-selector')
    const buttons = endpoints.locator('[data-testid="port-selector-button"]')
    await expect(buttons.first()).toContainText(/西郷.*隠岐の島町/)
    await expect(buttons.nth(1)).toContainText(/七類.*松江市/)
  })

  test('乗換を含むルートを検索ボタンが表示される（島前3島以外）', async ({ page }) => {
    await setupPublicPageStubs(page, { initialDeparture: 'HONDO_SHICHIRUI', initialArrival: 'SAIGO' })
    await page.goto('/')

    const transferButton = page.getByRole('button', { name: /乗換を含むルートを検索|Search routes with transfers/ })
    await expect(transferButton).toBeVisible()
  })

  test('島前3島間のルートでは乗換を含むルートを検索ボタンが表示されない', async ({ page }) => {
    const initializationErrors: string[] = []
    page.on('console', msg => {
      if (msg.type() === 'error' && msg.text().includes('NUXT_E1005')) {
        initializationErrors.push(msg.text())
      }
    })
    await setupPublicPageStubs(page, { initialDeparture: 'BEPPU', initialArrival: 'HISHIURA' })
    await page.goto('/')

    const endpoints = page.getByTestId('route-endpoints-selector').locator('[data-testid="port-selector-button"]')
    const transferButton = page.getByRole('button', { name: /乗換を含むルートを検索|Search routes with transfers/ })
    const expectRoute = async (departure: string, arrival: string) => {
      await expect(endpoints.first()).toContainText(departure)
      await expect(endpoints.nth(1)).toContainText(arrival)
      await expect(transferButton).not.toBeVisible()
    }
    await expectRoute('別府', '菱浦')
    await page.reload()
    await expectRoute('別府', '菱浦')

    // 菱浦 → 来居
    await endpoints.nth(1).click()
    await page.getByTestId('port-selector-modal').getByRole('button', { name: /来居/ }).click()
    await endpoints.first().click()
    await page.getByTestId('port-selector-modal').getByRole('button', { name: /菱浦/ }).click()
    await expectRoute('菱浦', '来居')

    // 来居 → 別府
    await endpoints.nth(1).click()
    await page.getByTestId('port-selector-modal').getByRole('button', { name: /別府/ }).click()
    await endpoints.first().click()
    await page.getByTestId('port-selector-modal').getByRole('button', { name: /来居/ }).click()
    await expectRoute('来居', '別府')
    await page.waitForLoadState('networkidle')
    expect(initializationErrors).toEqual([])
  })

  test('乗換を含むルートを検索ボタンをクリックすると乗換案内画面に遷移する', async ({ page }) => {
    await setupPublicPageStubs(page, { initialDeparture: 'HONDO_SHICHIRUI', initialArrival: 'SAIGO' })
    await page.goto('/')

    const transferButton = page.getByRole('button', { name: /乗換を含むルートを検索|Search routes with transfers/ })
    await transferButton.click()

    // URLが/transitに遷移し、パラメータが正しく設定されていることを確認
    await expect(page).toHaveURL(/\/transit/)
    await expect(page).toHaveURL(/departure=HONDO_SHICHIRUI/)
    await expect(page).toHaveURL(/arrival=SAIGO/)
    await expect(page).toHaveURL(/date=\d{4}-\d{2}-\d{2}/)
    await expect(page).toHaveURL(/time=00:00/)
  })
})
