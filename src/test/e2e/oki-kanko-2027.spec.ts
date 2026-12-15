import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { setupPublicPageStubs } from './utils/test-helpers'

const timetable = JSON.parse(readFileSync(resolve(process.cwd(), 'gtfs/generated/public/timetable.json'), 'utf8'))

const setupWithPublishedTimetable = async (page: Page, departure: string, arrival: string) => {
  await setupPublicPageStubs(page, { initialDeparture: departure, initialArrival: arrival, statusUnavailable: true })
  await page.addInitScript((data) => {
    window.localStorage.setItem('rawTimetable', JSON.stringify(data))
    window.localStorage.setItem('rawTimetable_time', Date.now().toString())
    const previousFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (decodeURIComponent(url).includes('timetable.json')) {
        return Promise.resolve(new Response(JSON.stringify(data), {
          status: 200,
          headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }
        }))
      }
      return previousFetch(input, init)
    }
  }, timetable)
  await page.goto('/')
}

test('フェリーどうぜんの元日と1月2日のダイヤを表示する', async ({ page }) => {
  await setupWithPublishedTimetable(page, 'HISHIURA', 'BEPPU')
  const date = page.getByLabel('出発日', { exact: true })
  const rows = page.getByRole('row').filter({ hasText: 'フェリーどうぜん' })
  await date.fill('2027-01-01')
  await expect(rows.filter({ hasText: '15:30' })).toContainText('15:45')
  await expect(rows.filter({ hasText: '17:20' })).toContainText('17:35')
  await expect(rows.filter({ hasText: '9:15' })).toHaveCount(0)
  await date.fill('2027-01-02')
  await expect(rows.filter({ hasText: '9:15' })).toContainText('9:30')
  await expect(rows.filter({ hasText: '15:30' })).toHaveCount(0)
})

test('いそかぜの秋季ダイヤを期間境界で切り替える', async ({ page }) => {
  await setupWithPublishedTimetable(page, 'HISHIURA', 'KURI')
  const date = page.getByLabel('出発日', { exact: true })
  const rows = page.getByRole('row').filter({ hasText: 'いそかぜ' })
  await date.fill('2027-08-31')
  await expect(rows.filter({ hasText: '17:29' })).toContainText('17:47')
  await date.fill('2027-09-01')
  await expect(rows.filter({ hasText: '17:39' })).toContainText('17:57')
  await expect(rows.filter({ hasText: '17:29' })).toHaveCount(0)
  await date.fill('2027-11-01')
  await expect(rows.filter({ hasText: '17:29' })).toContainText('17:47')
  await expect(rows.filter({ hasText: '17:39' })).toHaveCount(0)
})

test('いそかぜの別便を直通便として表示しない', async ({ page }) => {
  await setupWithPublishedTimetable(page, 'HISHIURA', 'BEPPU')
  await page.getByLabel('出発日', { exact: true }).fill('2027-01-04')
  const rows = page.getByRole('row').filter({ hasText: 'いそかぜ' })
  await expect(rows.filter({ hasText: '7:37' })).toContainText('7:44')
  await expect(rows.filter({ hasText: '8:34' })).toHaveCount(0)
})
