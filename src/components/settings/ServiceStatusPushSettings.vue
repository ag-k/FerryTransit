<template>
  <section aria-labelledby="service-status-push-title">
    <h3 id="service-status-push-title" class="text-lg font-medium text-app-fg">
      {{ $t('settings.serviceStatusPush.title') }}
    </h3>
    <p class="mt-1 text-sm text-app-muted">{{ $t('settings.serviceStatusPush.description') }}</p>

    <div class="mt-3 divide-y divide-app-border" :aria-busy="store.busy">
      <button
        v-for="group in serviceStatusGroups"
        :key="group"
        type="button"
        role="switch"
        :aria-checked="store.preferences[group] === true"
        :disabled="store.busy"
        class="flex min-h-12 w-full items-center justify-between gap-3 rounded-sm py-2 text-left text-sm font-medium text-app-fg focus-visible:outline-2 focus-visible:outline-app-primary disabled:opacity-60"
        @click="store.setPreference(group, !store.preferences[group])"
      >
        <span>{{ $t(group === 'oki-kisen' ? 'settings.serviceStatusPush.okiKisen' : 'DOZEN_LOCAL_SHIPS') }}</span>
        <span
          class="flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors"
          :class="store.preferences[group] ? 'bg-app-primary' : 'bg-app-border'"
          aria-hidden="true"
        >
          <span
            class="h-5 w-5 rounded-full bg-white shadow-sm transition-transform"
            :class="store.preferences[group] ? 'translate-x-5' : 'translate-x-0'"
          />
        </span>
      </button>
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
import { serviceStatusGroups } from '@/functions/src/serviceStatus/topics'
import { useServiceStatusPushStore } from '@/stores/serviceStatusPush'

const store = useServiceStatusPushStore()
</script>
