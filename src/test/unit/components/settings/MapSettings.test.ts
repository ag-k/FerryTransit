import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import MapSettings from '@/components/settings/MapSettings.vue'
import SettingsSwitch from '@/components/settings/SettingsSwitch.vue'
import { useSettingsStore } from '@/stores/settings'

describe('MapSettings', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.stubGlobal('useSettingsStore', useSettingsStore)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uses the shared 48px settings switch to update the map preference', async () => {
    const wrapper = mount(MapSettings, {
      global: {
        mocks: {
          $t: (key: string) => key
        }
      }
    })

    const toggle = wrapper.get('[data-testid="map-settings-toggle"]')
    const wasEnabled = useSettingsStore().mapEnabled
    expect(wrapper.getComponent(SettingsSwitch).element).toBe(toggle.element)
    expect(toggle.classes()).toEqual(expect.arrayContaining(['h-12', 'w-12']))
    expect(toggle.attributes('role')).toBe('switch')
    await toggle.trigger('click')
    expect(useSettingsStore().mapEnabled).toBe(!wasEnabled)
    expect(toggle.attributes('aria-checked')).toBe(String(!wasEnabled))
  })
})
