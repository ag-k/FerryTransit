import { Capacitor } from '@capacitor/core'
import type { PermissionState } from '@capacitor/core'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  getServiceStatusTopic, serviceStatusGroups, serviceStatusLanguages
} from '@/functions/src/serviceStatus/topics'
import type { ServiceStatusGroup, ServiceStatusLanguage } from '@/functions/src/serviceStatus/topics'
import { nativeFirebaseMessaging as FirebaseMessaging } from '@/utils/nativeFirebaseMessaging'

type Preferences = Partial<Record<ServiceStatusGroup, boolean>>
const storageKey = 'ferryTransitServiceStatusPush'
const topicTimeoutMs = 15_000

export const canUseServiceStatusPush = (configured: boolean) =>
  configured && Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('FirebaseMessaging')

const withTopicTimeout = async (request: Promise<unknown>) => {
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      request,
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Timed out syncing notification topics')), topicTimeoutMs)
      })
    ])
  } finally {
    clearTimeout(timeout)
  }
}

export const useServiceStatusPushStore = defineStore('serviceStatusPush', () => {
  const preferences = ref<Preferences>({})
  const permission = ref<PermissionState | null>(null)
  const failed = ref(false)
  const syncing = ref(false)
  const requestingPermission = ref(false)
  const busy = computed(() => syncing.value || requestingPermission.value)
  let language: ServiceStatusLanguage = 'ja'
  let work: Promise<void> | null = null
  let syncAgain = false

  function restore() {
    try {
      const saved: Preferences = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
      for (const group of serviceStatusGroups) {
        if (typeof saved?.[group] === 'boolean') preferences.value[group] = saved[group]
      }
    } catch {
      // Keep the default when saved preferences cannot be read.
    }
  }

  function save(next: Preferences) {
    localStorage.setItem(storageKey, JSON.stringify(next))
    preferences.value = next
  }

  async function sync() {
    const current = { ...preferences.value }
    const currentLanguage = language
    const configuredGroups = serviceStatusGroups.filter(group => current[group] !== undefined)
    if (!configuredGroups.length) return

    permission.value = (await FirebaseMessaging.checkPermissions()).receive
    if (!navigator.onLine) throw new Error('Device is offline')
    const allowed = permission.value === 'granted'
    if (allowed && configuredGroups.some(group => current[group])) {
      await withTopicTimeout(FirebaseMessaging.getToken())
    }

    for (const group of configuredGroups) {
      const subscribed = allowed && current[group]
      for (const code of serviceStatusLanguages) {
        if (subscribed && code === currentLanguage) continue
        await withTopicTimeout(FirebaseMessaging.unsubscribeFromTopic({ topic: getServiceStatusTopic(group, code) }))
      }
      if (subscribed) {
        await withTopicTimeout(FirebaseMessaging.subscribeToTopic({ topic: getServiceStatusTopic(group, currentLanguage) }))
      } else if (current[group] === false && preferences.value[group] === false) {
        save(Object.fromEntries(Object.entries(preferences.value).filter(([key]) => key !== group)))
      }
    }
  }

  function refresh(locale = language): Promise<void> {
    language = locale
    if (work) {
      syncAgain = true
      return work
    }
    syncing.value = true
    work = (async () => {
      do {
        syncAgain = false
        try {
          await sync()
          failed.value = false
        } catch {
          failed.value = true
        }
      } while (syncAgain)
    })().finally(() => {
      work = null
      syncing.value = false
    })
    return work
  }

  async function setPreference(group: ServiceStatusGroup, enabled: boolean) {
    if (busy.value) return
    failed.value = false
    if (enabled) {
      requestingPermission.value = true
      try {
        permission.value = (await FirebaseMessaging.checkPermissions()).receive
        if (permission.value === 'prompt' || permission.value === 'prompt-with-rationale') {
          permission.value = (await FirebaseMessaging.requestPermissions()).receive
        }
        if (permission.value !== 'granted') return
      } catch {
        failed.value = true
        return
      } finally {
        requestingPermission.value = false
      }
    }

    try {
      save({ ...preferences.value, [group]: enabled })
      await refresh()
    } catch {
      failed.value = true
    }
  }

  return { preferences, permission, failed, busy, restore, refresh, setPreference }
})
