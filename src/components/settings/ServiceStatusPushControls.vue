<template>
  <div>
    <div class="divide-y divide-app-border" :aria-busy="store.busy">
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
  </div>
</template>

<script setup lang="ts">
import { serviceStatusGroups } from '@/functions/src/serviceStatus/topics'
import { useServiceStatusPushStore } from '@/stores/serviceStatusPush'
import SettingsSwitch from './SettingsSwitch.vue'

const store = useServiceStatusPushStore()
const groupLabels = {
  'oki-kisen': 'settings.serviceStatusPush.okiKisen',
  dozen: 'DOZEN_LOCAL_SHIPS'
} as const
</script>
