<template>
  <ConfirmDialog
    :is-open="isOpen"
    :title="$t('settings.serviceStatusPush.guide.title')"
    :message="$t('settings.serviceStatusPush.guide.message')"
    :confirm-text="$t(hasEnabledNotifications ? 'settings.serviceStatusPush.guide.close' : 'settings.serviceStatusPush.guide.later')"
    hide-cancel
    @confirm="isOpen = false"
    @cancel="isOpen = false"
  >
    <ServiceStatusPushControls class="mb-6" />
  </ConfirmDialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import { canUseServiceStatusPush, useServiceStatusPushStore } from '@/stores/serviceStatusPush'
import ServiceStatusPushControls from './ServiceStatusPushControls.vue'

const isOpen = ref(false)
const runtimeConfig = useRuntimeConfig()
const store = useServiceStatusPushStore()
const hasEnabledNotifications = computed(() => Object.values(store.preferences).includes(true))

onMounted(() => {
  if (!canUseServiceStatusPush(runtimeConfig.public.features.serviceStatusPush)) return

  const guideSeenKey = 'ferryTransitServiceStatusPushGuideSeen'
  try {
    if (localStorage.getItem(guideSeenKey) === '1') return
    localStorage.setItem(guideSeenKey, '1')
  } catch {
    // Show the guide for this launch if its state cannot be persisted.
  }

  isOpen.value = !hasEnabledNotifications.value
})
</script>
