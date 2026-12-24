import { describe, expect, it, vi } from 'vitest'
import { setOptions } from '@googlemaps/js-api-loader'
import { configureGoogleMapsLoader } from '../../../utils/googleMapsLoader'

vi.mock('@googlemaps/js-api-loader', () => ({ setOptions: vi.fn() }))

describe('configureGoogleMapsLoader', () => {
  it('uses the first page locale and configures Maps once per page load', () => {
    configureGoogleMapsLoader('test-key', 'en-US')
    configureGoogleMapsLoader('test-key', 'ja')

    expect(setOptions).toHaveBeenCalledExactlyOnceWith({
      key: 'test-key', v: 'weekly', language: 'en', region: 'JP'
    })
  })
})
