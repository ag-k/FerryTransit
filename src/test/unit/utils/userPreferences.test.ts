import { describe, expect, it, vi } from 'vitest'
import {
  LOCALE_STORAGE_KEY,
  getInitialBrowserLocale,
  getPreferredLocaleRootRedirect,
  readPreferredLocale,
  resolveInitialRootLocale,
  savePreferredLocale
} from '@/utils/userPreferences'

describe('userPreferences', () => {
  it.each([
    [['ja'], 'ja'],
    [['ja-JP'], 'ja'],
    [['JA-jp', 'en-US'], 'ja'],
    [['en-US'], 'en'],
    [['zh-CN'], 'en'],
    [['zh-TW'], 'en'],
    [['es-ES'], 'en'],
    [['fr-FR'], 'en'],
    [['es-ES', 'ja-JP'], 'en'],
    [['zh-CN', 'ja-JP', 'en-US'], 'en'],
    [['en-US', 'ja-JP'], 'en'],
    [['ja-JP', 'es-ES'], 'ja'],
    [['javanese'], 'en'],
    [[], 'en']
  ] as const)('第一優先言語 %j から %s を選ぶ', (languages, expected) => {
    expect(getInitialBrowserLocale(languages)).toBe(expected)
  })

  it('優先言語一覧がない場合だけ navigator.language を使う', () => {
    expect(getInitialBrowserLocale([], 'ja-JP')).toBe('ja')
    expect(getInitialBrowserLocale([], 'es-ES')).toBe('en')
    expect(getInitialBrowserLocale(['es-ES'], 'ja-JP')).toBe('en')
  })

  it('保存した手動選択、既存Cookie、第一優先言語の順でルート言語を決める', () => {
    expect(resolveInitialRootLocale('/', 'ja', 'en', ['en-US'])).toBe('ja')
    expect(resolveInitialRootLocale('/', 'en', 'ja', ['ja-JP'])).toBe('en')
    expect(resolveInitialRootLocale('/', null, 'ja', ['es-ES'])).toBe('ja')
    expect(resolveInitialRootLocale('/', null, 'en', ['ja-JP'])).toBe('en')
    expect(resolveInitialRootLocale('/', 'invalid', 'invalid', ['zh-CN', 'ja-JP'])).toBe('en')
    expect(resolveInitialRootLocale('/', null, null, ['ja-JP'])).toBe('ja')
  })

  it.each(['/en', '/en/settings', '/settings', '/transit'])('直接URL %s を自動判定で上書きしない', (path) => {
    expect(resolveInitialRootLocale(path, 'en', 'en', ['ja-JP'])).toBeNull()
    expect(resolveInitialRootLocale(path, 'ja', 'ja', ['en-US'])).toBeNull()
  })

  it.each(['ja', 'en'] as const)('対応言語 %s を保存・復元する', (locale) => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    }

    savePreferredLocale(storage, locale)

    expect(values.get(LOCALE_STORAGE_KEY)).toBe(locale)
    expect(readPreferredLocale(storage)).toBe(locale)
  })

  it('未対応値は復元しない', () => {
    expect(readPreferredLocale({ getItem: () => 'fr' })).toBeNull()
  })

  it('Storage例外時も言語切替を妨げない', () => {
    const getItem = vi.fn(() => {
      throw new Error('unavailable')
    })
    const setItem = vi.fn(() => {
      throw new Error('unavailable')
    })

    expect(readPreferredLocale({ getItem })).toBeNull()
    expect(() => savePreferredLocale({ setItem }, 'en')).not.toThrow()
  })

  it('保存済み英語では未接頭辞のルートだけを英語ルートへ正規化する', () => {
    expect(getPreferredLocaleRootRedirect('/', 'en')).toBe('/en')
    expect(getPreferredLocaleRootRedirect('/transit', 'en')).toBeNull()
    expect(getPreferredLocaleRootRedirect('/ja/status', 'en')).toBeNull()
    expect(getPreferredLocaleRootRedirect('/en', 'ja')).toBeNull()
    expect(getPreferredLocaleRootRedirect('/', null)).toBeNull()
  })
})
