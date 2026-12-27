<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useUIStore } from '@/stores/ui'

const { locale } = useI18n({ useScope: 'global' })
useHead(() => ({ htmlAttrs: { lang: locale.value } }))

// Initialize theme on client side only
onMounted(() => {
  const uiStore = useUIStore()
  uiStore.initializeTheme()
})
</script>
