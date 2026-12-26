import { flushPromises, mount } from '@vue/test-utils'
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
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getToken: vi.fn(),
    subscribeToTopic: vi.fn(),
    unsubscribeFromTopic: vi.fn()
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
  vi.resetAllMocks()
  const storage = new Map<string, string>()
  vi.mocked(localStorage.getItem).mockImplementation(key => storage.get(key) ?? null)
  vi.mocked(localStorage.setItem).mockImplementation((key, value) => { storage.set(key, value) })
  isNativePlatform.mockReturnValue(true)
  isPluginAvailable.mockReturnValue(true)
  vi.mocked(FirebaseMessaging.checkPermissions).mockResolvedValue({ receive: 'granted' })
  vi.mocked(FirebaseMessaging.requestPermissions).mockResolvedValue({ receive: 'granted' })
  vi.mocked(FirebaseMessaging.getToken).mockResolvedValue({ token: 'test-token' })
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { features: { serviceStatusPush: true } } }))
  vi.stubGlobal('navigateTo', navigate)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('初回の案内でOS権限を取得し、2航路を個別にオンにして保存できる', async () => {
  vi.mocked(FirebaseMessaging.checkPermissions).mockResolvedValueOnce({ receive: 'prompt' })
  const pinia = createPinia()
  const wrapper = mountGuide(pinia)
  try {
    await nextTick()
    const dialog = wrapper.get('[role="dialog"]')
    const okiKisen = () => wrapper.get<HTMLButtonElement>('[role="switch"][aria-label="okiKisen"]')
    const dozen = () => wrapper.get<HTMLButtonElement>('[role="switch"][aria-label="DOZEN_LOCAL_SHIPS"]')
    expect(dialog.attributes('aria-describedby')).toBe(dialog.get('p').attributes('id'))
    expect(localStorage.getItem(guideSeenKey)).toBe('1')
    expect(okiKisen().attributes('aria-checked')).toBe('false')
    expect(dozen().attributes('aria-checked')).toBe('false')
    expect(FirebaseMessaging.requestPermissions).not.toHaveBeenCalled()
    expect(FirebaseMessaging.subscribeToTopic).not.toHaveBeenCalled()

    await okiKisen().trigger('click')
    await vi.waitFor(() => {
      expect(okiKisen().attributes('aria-checked')).toBe('true')
      expect(dozen().element.disabled).toBe(false)
    })

    expect(FirebaseMessaging.requestPermissions).toHaveBeenCalledOnce()
    expect(FirebaseMessaging.subscribeToTopic).toHaveBeenCalledExactlyOnceWith({ topic: 'service-status-oki-kisen-ja' })
    expect(dozen().attributes('aria-checked')).toBe('false')

    await dozen().trigger('click')
    await vi.waitFor(() => {
      expect(dozen().attributes('aria-checked')).toBe('true')
      expect(dozen().element.disabled).toBe(false)
    })

    expect(FirebaseMessaging.requestPermissions).toHaveBeenCalledOnce()
    expect(FirebaseMessaging.subscribeToTopic).toHaveBeenLastCalledWith({ topic: 'service-status-dozen-ja' })

    const close = wrapper.get('[role="dialog"] button:not([role="switch"])')
    expect(close.text()).toBe('close')
    await close.trigger('click')

    expect(navigate).not.toHaveBeenCalled()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    const reopenedStore = useServiceStatusPushStore(createPinia())
    reopenedStore.restore()
    expect(reopenedStore.preferences).toEqual({ 'oki-kisen': true, dozen: true })
  } finally {
    wrapper.unmount()
  }
})

it('OSの通知許可を拒否した場合はスイッチをオフのままにして端末設定を案内する', async () => {
  vi.mocked(FirebaseMessaging.checkPermissions).mockResolvedValueOnce({ receive: 'prompt' })
  vi.mocked(FirebaseMessaging.requestPermissions).mockResolvedValueOnce({ receive: 'denied' })
  const wrapper = mountGuide()
  try {
    await nextTick()
    const dialog = wrapper.get('[role="dialog"]')
    const dozen = dialog.get('[role="switch"][aria-label="DOZEN_LOCAL_SHIPS"]')
    await dozen.trigger('click')
    await flushPromises()

    expect(dozen.attributes('aria-checked')).toBe('false')
    expect(FirebaseMessaging.subscribeToTopic).not.toHaveBeenCalled()
    expect(dialog.get('[role="status"]').text()).toBe('permissionDenied')
  } finally {
    wrapper.unmount()
  }
})

it('通知設定の同期に失敗した場合はダイアログ内で再試行できる', async () => {
  vi.mocked(FirebaseMessaging.subscribeToTopic).mockRejectedValueOnce(new Error('offline'))
  const wrapper = mountGuide()
  try {
    await nextTick()
    const dialog = wrapper.get('[role="dialog"]')
    await dialog.get('[role="switch"][aria-label="okiKisen"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.get('[role="dialog"] [role="status"]').text()).toBe('syncFailed'))
    const retry = wrapper.findAll('[role="dialog"] button').find(button => button.text() === 'tryAgain')
    expect(retry).toBeDefined()
    await retry!.trigger('click')
    await vi.waitFor(() => expect(wrapper.find('[role="dialog"] [role="status"]').exists()).toBe(false))
    expect(FirebaseMessaging.subscribeToTopic).toHaveBeenCalledTimes(2)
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
  expect(FirebaseMessaging.requestPermissions).not.toHaveBeenCalled()
  expect(FirebaseMessaging.subscribeToTopic).not.toHaveBeenCalled()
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
