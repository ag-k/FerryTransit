import { setOptions } from '@googlemaps/js-api-loader'
import { getGoogleMapsLocaleOptions } from './googleMapsLocale'

let configured = false

export const configureGoogleMapsLoader = (key: string, locale: unknown) => {
  if (configured) return

  const { language, region } = getGoogleMapsLocaleOptions(locale)
  setOptions({ key, v: 'weekly', language, region })
  configured = true
}
