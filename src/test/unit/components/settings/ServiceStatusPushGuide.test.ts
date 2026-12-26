import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ServiceStatusPushGuide from '@/components/settings/ServiceStatusPushGuide.vue'
import { useServiceStatusPushStore } from '@/stores/serviceStatusPush'
import { nativeFirebaseMessaging as FirebaseMessaging } from '@/utils/nativeFirebaseMessaging'

const { isNativePlatform, isPluginAvailable } = vi.hoisted(() => ({
  isNativePlatform: vi.fn(() => true),
  isPluginAvailable: vi.fn(() => true)
}))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform, isPluginAvailable } }))
vi.mock('@/utils/nativeFirebaseMessaging', () => ({
  nativeFirebaseMessaging: {
    requestPermissions: vi.fn(),
    subscribeToTopic: vi.fn()
  }
}))

const t = (key: string) => key.split('.').at(-1)
const guideSeenKey = 'ferryTransitServiceStatusPushGuideSeen'
const navigate = vi.fn()

function mountGuide(pinia = createPinia()) {
  return mount(ServiceStatusPushGuide, {
    global: {
      plugins: [pinia],
      mocks: { $t: t },
      stubs: { Teleport: true, FocusTrap: { template: '<div><slot /></div>' } }
    }
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  const storage = new Map<string, string>()
  vi.mocked(localStorage.getItem).mockImplementation(key => storage.get(key) ?? null)
  vi.mocked(localStorage.setItem).mockImplementation((key, value) => { storage.set(key, value) })
  isNativePlatform.mockReturnValue(true)
  isPluginAvailable.mockReturnValue(true)
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { features: { serviceStatusPush: true } } }))
  vi.stubGlobal('useLocalePath', () => (path: string) => `/en${path}`)
  vi.stubGlobal('navigateTo', navigate)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('初回起動時に案内し、選んだ場合は現在の言語の通知設定を開く', async () => {
  const wrapper = mountGuide()
  try {
    await nextTick()
    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.attributes('aria-describedby')).toBe(dialog.get('p').attributes('id'))
    expect(localStorage.getItem(guideSeenKey)).toBe('1')
    expect(navigate).not.toHaveBeenCalled()

    const openSettings = dialog.findAll('button').find(button => button.text() === 'openSettings')
    expect(openSettings).toBeDefined()
    await openSettings!.trigger('click')

    expect(navigate).toHaveBeenCalledWith({ path: '/en/settings', hash: '#service-status-notifications' })
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(FirebaseMessaging.requestPermissions).not.toHaveBeenCalled()
    expect(FirebaseMessaging.subscribeToTopic).not.toHaveBeenCalled()
  } finally {
    wrapper.unmount()
  }
})

it('あとで閉じた場合は、次の起動で再表示しない', async () => {
  const wrapper = mountGuide()
  await nextTick()
  const later = wrapper.findAll('button').find(button => button.text() === 'later')
  expect(later).toBeDefined()
  await later!.trigger('click')

  expect(navigate).not.toHaveBeenCalled()
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  wrapper.unmount()

  const restarted = mountGuide()
  await nextTick()
  expect(restarted.find('[role="dialog"]').exists()).toBe(false)
  restarted.unmount()
})

it('すでに通知を受け取っている端末には案内しない', async () => {
  const pinia = createPinia()
  useServiceStatusPushStore(pinia).preferences = { dozen: true }

  const wrapper = mountGuide(pinia)
  await nextTick()
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  expect(localStorage.getItem(guideSeenKey)).toBe('1')
  wrapper.unmount()
})

it.each([
  ['Web版', false, true, true],
  ['通知機能が無効', true, true, false],
  ['通知プラグインが利用できない', true, false, true]
] as const)('%sでは表示せず、表示済みにしない', async (_label, native, plugin, configured) => {
  isNativePlatform.mockReturnValue(native)
  isPluginAvailable.mockReturnValue(plugin)
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { features: { serviceStatusPush: configured } } }))

  const wrapper = mountGuide()
  await nextTick()
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  expect(localStorage.getItem(guideSeenKey)).toBeNull()
  wrapper.unmount()
})
