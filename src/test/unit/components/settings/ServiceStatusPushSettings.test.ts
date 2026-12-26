import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { beforeEach, expect, it, vi } from 'vitest'
import Settings from '@/components/settings/ServiceStatusPushSettings.vue'
import SettingsSwitch from '@/components/settings/SettingsSwitch.vue'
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

beforeEach(() => {
  store.preferences = { 'oki-kisen': true, dozen: false }
  store.busy = false
  store.setPreference.mockClear()
})

it('2つの運航会社の通知を別々のスイッチで変更できる', async () => {
  const wrapper = mount(Settings, { global: { mocks: { $t: (key: string) => key } } })
  const [okiKisen, dozen] = wrapper.findAllComponents(SettingsSwitch)
  expect(okiKisen?.attributes('aria-checked')).toBe('true')
  expect(dozen?.attributes('aria-checked')).toBe('false')
  expect(okiKisen?.get('span:first-child').classes()).toContain('dark:bg-white')
  expect(dozen?.get('span:first-child').classes()).toContain('dark:bg-gray-600')
  expect(dozen?.classes()).toEqual(expect.arrayContaining(['h-12', 'w-12']))

  await dozen!.trigger('click')
  expect(store.setPreference).toHaveBeenCalledWith('dozen', true)
  expect(okiKisen?.attributes('aria-checked')).toBe('true')
  expect(dozen?.attributes('aria-checked')).toBe('true')
})

it('運航会社名のタップでも通知を切り替えられる', async () => {
  const wrapper = mount(Settings, { global: { mocks: { $t: (key: string) => key } } })

  await wrapper.get('label > span').trigger('click')

  expect(store.setPreference).toHaveBeenCalledExactlyOnceWith('oki-kisen', false)
})

it('設定の同期中は通知スイッチを操作できない', async () => {
  store.busy = true
  const wrapper = mount(Settings, { global: { mocks: { $t: (key: string) => key } } })
  const switchButton = wrapper.get<HTMLButtonElement>('[role="switch"]')

  expect(switchButton.element.disabled).toBe(true)
  await switchButton.trigger('click')
  expect(store.setPreference).not.toHaveBeenCalled()
})

it('初回ガイダンスから案内されたときは通知設定までスクロールする', async () => {
  const route = reactive({ hash: '' })
  const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
  vi.stubGlobal('useRoute', () => route)
  const wrapper = mount(Settings, { global: { mocks: { $t: (key: string) => key } } })
  try {
    expect(scroll).not.toHaveBeenCalled()

    route.hash = '#service-status-notifications'
    await nextTick()

    expect(scroll).toHaveBeenCalledWith({ block: 'start' })
    expect(scroll.mock.contexts[0]).toBe(wrapper.get('#service-status-notifications').element)
  } finally {
    wrapper.unmount()
    scroll.mockRestore()
    vi.unstubAllGlobals()
  }
})
