import { Capacitor } from '@capacitor/core'
import { serviceStatusChannel, serviceStatusGroups } from '@/functions/src/serviceStatus/topics'
import type { ServiceStatusGroup } from '@/functions/src/serviceStatus/topics'
import { canUseServiceStatusPush, useServiceStatusPushStore } from '@/stores/serviceStatusPush'
import { useFerryStore } from '@/stores/ferry'
import { APP_RESUME_EVENT } from '@/composables/useTodayRollover'
import { createLogger } from '@/utils/logger'
import { nativeFirebaseMessaging as FirebaseMessaging } from '@/utils/nativeFirebaseMessaging'

export default defineNuxtPlugin(nuxtApp => {
  if (!canUseServiceStatusPush(useRuntimeConfig().public.features.serviceStatusPush)) return

  const logger = createLogger('ServiceStatusPush')
  const store = useServiceStatusPushStore()
  const ferryStore = useFerryStore()
  const router = useRouter()
  const localePath = useLocalePath()
  const { locale } = nuxtApp.$i18n
  store.restore()

  const sync = () => {
    void store.refresh(locale.value === 'en' ? 'en' : 'ja')
  }
  const register = (listener: Promise<unknown>) => {
    listener.catch(error => logger.warn('Could not register the notification listener', error))
  }

  register(FirebaseMessaging.addListener('notificationActionPerformed', ({ notification }) => {
    if (notification.data?.type !== serviceStatusChannel) return
    void router.isReady().then(async () => {
      await router.replace(localePath('/status'))
      await ferryStore.fetchShipStatus()
    }).catch(error => logger.warn('Could not open ship status from the notification', error))
  }))
  if (Capacitor.getPlatform() === 'ios') {
    register(FirebaseMessaging.addListener('apnsTokenReceived', sync))
  } else {
    register(FirebaseMessaging.addListener('notificationReceived', ({ notification }) => {
      const group = notification.data?.group as ServiceStatusGroup
      if (notification.data?.type !== serviceStatusChannel ||
        !serviceStatusGroups.includes(group) || !store.preferences[group] || !notification.body) return
      nuxtApp.$toast.info(notification.body)
    }))
  }
  register(FirebaseMessaging.addListener('tokenReceived', sync))
  watch(locale, sync)
  window.addEventListener(APP_RESUME_EVENT, sync)
  window.addEventListener('online', sync)
  nuxtApp.hook('app:mounted', sync)
})
