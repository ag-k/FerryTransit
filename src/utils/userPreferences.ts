export type SupportedLocale = 'ja' | 'en'

export const LOCALE_STORAGE_KEY = 'ferry-transit-locale'

/** Only the first device/browser preference determines a first-time visit. */
export const getInitialBrowserLocale = (
  languages: readonly string[] = [],
  language?: string
): SupportedLocale => {
  const primaryLanguage = (languages[0] ?? language ?? '').trim().toLowerCase()
  return primaryLanguage.split('-')[0] === 'ja' ? 'ja' : 'en'
}

export const resolveInitialRootLocale = (
  path: string,
  preferredLocale: string | null | undefined,
  cookieLocale: string | null | undefined,
  languages: readonly string[] = [],
  language?: string
): SupportedLocale | null => {
  // Explicit localized URLs and unprefixed deep links keep their own locale.
  if (path !== '/') return null
  if (preferredLocale === 'ja' || preferredLocale === 'en') return preferredLocale
  if (cookieLocale === 'ja' || cookieLocale === 'en') return cookieLocale
  return getInitialBrowserLocale(languages, language)
}

const isSupportedLocale = (value: string | null): value is SupportedLocale => {
  return value === 'ja' || value === 'en'
}

export const readPreferredLocale = (storage: Pick<Storage, 'getItem'>): SupportedLocale | null => {
  try {
    const value = storage.getItem(LOCALE_STORAGE_KEY)
    return isSupportedLocale(value) ? value : null
  } catch {
    return null
  }
}

export const savePreferredLocale = (
  storage: Pick<Storage, 'setItem'>,
  locale: SupportedLocale
) => {
  try {
    storage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // ストレージが利用できない環境でも言語切替自体は継続する。
  }
}

/**
 * The default locale has no URL prefix. Redirect only the unprefixed root when
 * the user explicitly selected English; explicit deep-link locales win.
 */
export const getPreferredLocaleRootRedirect = (
  path: string,
  preferredLocale: SupportedLocale | null
): string | null => path === '/' && preferredLocale === 'en' ? '/en' : null
