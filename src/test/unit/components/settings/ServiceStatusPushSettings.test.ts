import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { expect, it, vi } from 'vitest'
import Settings from '@/components/settings/ServiceStatusPushSettings.vue'
import type { ServiceStatusGroup } from '@/functions/src/serviceStatus/topics'

const store = reactive({
  preferences: { 'oki-kisen': true, dozen: false },
  busy: false,
  permission: 'granted',
  failed: false,
  setPreference: vi.fn((group: ServiceStatusGroup, enabled: boolean) => {
    store.preferences[group] = enabled
  })
})

vi.mock('@/stores/serviceStatusPush', () => ({ useServiceStatusPushStore: () => store }))

it('2つの運航会社の通知を別々のスイッチで変更できる', async () => {
  const wrapper = mount(Settings, { global: { mocks: { $t: (key: string) => key } } })
  const [okiKisen, dozen] = wrapper.findAll('[role="switch"]')
  expect(okiKisen?.attributes('aria-checked')).toBe('true')
  expect(dozen?.attributes('aria-checked')).toBe('false')

  await dozen!.trigger('click')
  expect(store.setPreference).toHaveBeenCalledWith('dozen', true)
  expect(okiKisen?.attributes('aria-checked')).toBe('true')
  expect(dozen?.attributes('aria-checked')).toBe('true')
})
