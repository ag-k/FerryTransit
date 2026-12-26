<template>
  <ConfirmDialog
    :is-open="isOpen"
    :title="$t('settings.serviceStatusPush.guide.title')"
    :message="$t('settings.serviceStatusPush.guide.message')"
    :confirm-text="$t('settings.serviceStatusPush.guide.openSettings')"
    :cancel-text="$t('settings.serviceStatusPush.guide.later')"
    @confirm="openSettings"
    @cancel="isOpen = false"
  />
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { canUseServiceStatusPush, useServiceStatusPushStore } from '@/stores/serviceStatusPush'

const isOpen = ref(false)
const runtimeConfig = useRuntimeConfig()
const localePath = useLocalePath()

onMounted(() => {
  if (!canUseServiceStatusPush(runtimeConfig.public.features.serviceStatusPush)) return

  const guideSeenKey = 'ferryTransitServiceStatusPushGuideSeen'
  try {
    if (localStorage.getItem(guideSeenKey) === '1') return
    localStorage.setItem(guideSeenKey, '1')
  } catch {
    // Show the guide for this launch if its state cannot be persisted.
  }

  const { preferences } = useServiceStatusPushStore()
  isOpen.value = !Object.values(preferences).includes(true)
})

function openSettings() {
  isOpen.value = false
  return navigateTo({ path: localePath('/settings'), hash: '#service-status-notifications' })
}
</script>
