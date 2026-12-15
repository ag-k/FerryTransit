import { LOCALE_STORAGE_KEY, readPreferredLocale, resolveInitialRootLocale, type SupportedLocale } from '~/utils/userPreferences'

export default defineNuxtPlugin({
  name: 'initial-locale',
  enforce: 'pre',
  setup(nuxtApp) {
    // Capture the previous choice before i18n writes an automatically detected cookie.
    let preferredLocale: SupportedLocale | null = null
    try {
      preferredLocale = readPreferredLocale(window.localStorage)
    } catch {
      // Access to localStorage itself can be blocked by browser privacy settings.
    }
    const initialLocale = resolveInitialRootLocale(
      window.location.pathname,
      preferredLocale,
      useCookie<string>(LOCALE_STORAGE_KEY).value,
      navigator.languages,
      navigator.language
    )

    nuxtApp.hook('i18n:beforeLocaleSwitch', (options) => {
      if (options.initialSetup && initialLocale) {
        options.newLocale = initialLocale
      }
    })
  }
})
