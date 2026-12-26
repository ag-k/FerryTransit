<template>
  <section id="service-status-notifications" ref="section" class="scroll-mt-4" aria-labelledby="service-status-push-title">
    <h3 id="service-status-push-title" class="text-lg font-medium text-app-fg">
      {{ $t('settings.serviceStatusPush.title') }}
    </h3>
    <p class="mt-1 text-sm text-app-muted">{{ $t('settings.serviceStatusPush.description') }}</p>

    <ServiceStatusPushControls class="mt-3" />
  </section>
</template>

<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import ServiceStatusPushControls from './ServiceStatusPushControls.vue'

const route = useRoute()
const section = ref<HTMLElement | null>(null)

watchEffect(() => {
  if (route.hash === '#service-status-notifications') {
    section.value?.scrollIntoView({ block: 'start' })
  }
}, { flush: 'post' })
</script>
