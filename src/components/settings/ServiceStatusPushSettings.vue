<template>
  <section id="service-status-notifications" ref="section" class="scroll-mt-4" aria-labelledby="service-status-push-title">
    <h3 id="service-status-push-title" class="text-lg font-medium text-app-fg">
      {{ $t('settings.serviceStatusPush.title') }}
    </h3>
    <p class="mt-1 text-sm text-app-muted">{{ $t('settings.serviceStatusPush.description') }}</p>

    <div class="mt-3 divide-y divide-app-border" :aria-busy="store.busy">
      <label
        v-for="group in serviceStatusGroups"
        :key="group"
        class="flex items-center justify-between gap-3 text-sm font-medium text-app-fg"
        :class="store.busy ? 'cursor-default' : 'cursor-pointer'"
      >
        <span>{{ $t(groupLabels[group]) }}</span>
        <SettingsSwitch
          :checked="store.preferences[group] === true"
          :label="$t(groupLabels[group])"
          :disabled="store.busy"
          @update:checked="store.setPreference(group, $event)"
        />
      </label>
    </div>

    <p v-if="store.permission === 'denied'" role="status" class="mt-2 text-sm text-app-muted">
      {{ $t('settings.serviceStatusPush.permissionDenied') }}
    </p>
    <div v-if="store.failed" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <p role="status" class="text-app-muted">{{ $t('settings.serviceStatusPush.syncFailed') }}</p>
      <button
        type="button"
        class="min-h-11 font-medium text-app-primary underline disabled:opacity-60"
        :disabled="store.busy"
        @click="store.refresh()"
      >
        {{ $t('error.tryAgain') }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import { serviceStatusGroups } from '@/functions/src/serviceStatus/topics'
import { useServiceStatusPushStore } from '@/stores/serviceStatusPush'
import SettingsSwitch from './SettingsSwitch.vue'

const store = useServiceStatusPushStore()
const route = useRoute()
const section = ref<HTMLElement | null>(null)
const groupLabels = {
  'oki-kisen': 'settings.serviceStatusPush.okiKisen',
  dozen: 'DOZEN_LOCAL_SHIPS'
} as const

watchEffect(() => {
  if (route.hash === '#service-status-notifications') {
    section.value?.scrollIntoView({ block: 'start' })
  }
}, { flush: 'post' })
</script>
