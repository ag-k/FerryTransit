import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nativeFirebaseMessaging as FirebaseMessaging } from '@/utils/nativeFirebaseMessaging'
import { canUseServiceStatusPush, useServiceStatusPushStore } from '@/stores/serviceStatusPush'

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => true }
}))
vi.mock('@/utils/nativeFirebaseMessaging', () => ({
  nativeFirebaseMessaging: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getToken: vi.fn(),
    subscribeToTopic: vi.fn(),
    unsubscribeFromTopic: vi.fn()
  }
}))

describe('運航状況の通知設定', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    const storage = new Map<string, string>()
    vi.mocked(localStorage.getItem).mockImplementation(key => storage.get(key) ?? null)
    vi.mocked(localStorage.setItem).mockImplementation((key, value) => { storage.set(key, value) })
    vi.mocked(FirebaseMessaging.checkPermissions).mockResolvedValue({ receive: 'granted' })
    vi.mocked(FirebaseMessaging.getToken).mockResolvedValue({ token: 'test-token' })
    setActivePinia(createPinia())
  })

  it('初期状態では通知権限を求めず、FCMにも登録しない', async () => {
    const store = useServiceStatusPushStore()
    store.restore()
    await store.refresh()

    expect(canUseServiceStatusPush(false)).toBe(false)
    expect(store.preferences).toEqual({})
    expect(FirebaseMessaging.checkPermissions).not.toHaveBeenCalled()
    expect(FirebaseMessaging.getToken).not.toHaveBeenCalled()
  })

  it('隠岐汽船と島前内航船を個別に購読・解除する', async () => {
    const store = useServiceStatusPushStore()
    await store.setPreference('oki-kisen', true)
    expect(store.preferences).toEqual({ 'oki-kisen': true })
    expect(FirebaseMessaging.subscribeToTopic).toHaveBeenLastCalledWith({ topic: 'service-status-oki-kisen-ja' })

    await store.setPreference('dozen', true)
    await store.setPreference('oki-kisen', false)
    expect(store.preferences).toEqual({ dozen: true })
    expect(FirebaseMessaging.unsubscribeFromTopic).toHaveBeenCalledWith({ topic: 'service-status-oki-kisen-ja' })
    expect(FirebaseMessaging.subscribeToTopic).toHaveBeenLastCalledWith({ topic: 'service-status-dozen-ja' })

    setActivePinia(createPinia())
    const restarted = useServiceStatusPushStore()
    restarted.restore()
    expect(restarted.preferences).toEqual({ dozen: true })
  })

  it('権限を拒否すると購読せず、設定をオンにしない', async () => {
    vi.mocked(FirebaseMessaging.checkPermissions).mockResolvedValue({ receive: 'prompt' })
    vi.mocked(FirebaseMessaging.requestPermissions).mockResolvedValue({ receive: 'denied' })
    const store = useServiceStatusPushStore()
    await store.setPreference('dozen', true)

    expect(store.permission).toBe('denied')
    expect(store.preferences).toEqual({})
    expect(FirebaseMessaging.subscribeToTopic).not.toHaveBeenCalled()
  })

  it('言語を変更した場合は古い言語の通知を解除する', async () => {
    const store = useServiceStatusPushStore()
    await store.setPreference('dozen', true)
    await store.refresh('en')

    expect(FirebaseMessaging.unsubscribeFromTopic).toHaveBeenLastCalledWith({ topic: 'service-status-dozen-ja' })
    expect(FirebaseMessaging.subscribeToTopic).toHaveBeenLastCalledWith({ topic: 'service-status-dozen-en' })
  })

  it('解除に失敗したときはオフの操作を保存し、再起動後に再試行する', async () => {
    const store = useServiceStatusPushStore()
    await store.setPreference('dozen', true)
    vi.mocked(FirebaseMessaging.unsubscribeFromTopic).mockRejectedValueOnce(new Error('offline'))
    await store.setPreference('dozen', false)
    expect(store.failed).toBe(true)
    expect(store.preferences.dozen).toBe(false)

    setActivePinia(createPinia())
    const restarted = useServiceStatusPushStore()
    restarted.restore()
    expect(restarted.preferences.dozen).toBe(false)
    await restarted.refresh()
    expect(restarted.failed).toBe(false)
    expect(restarted.preferences).toEqual({})
    expect(FirebaseMessaging.unsubscribeFromTopic).toHaveBeenLastCalledWith({ topic: 'service-status-dozen-en' })
  })
})
