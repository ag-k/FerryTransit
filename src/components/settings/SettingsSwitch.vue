<template>
  <button
    type="button"
    role="switch"
    :aria-checked="checked"
    :aria-label="label"
    :disabled="disabled"
    class="relative inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-app-primary-2 focus:ring-offset-2 focus:ring-offset-app-bg disabled:cursor-default disabled:opacity-60"
    @click="emit('update:checked', !checked)"
  >
    <span
      class="pointer-events-none absolute h-6 w-11 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out"
      :class="checked ? 'bg-app-primary dark:bg-white' : 'bg-app-border dark:bg-gray-600'"
      aria-hidden="true"
    />
    <span
      class="pointer-events-none relative inline-block h-5 w-5 transform rounded-full bg-app-surface shadow ring-0 transition duration-200 ease-in-out"
      :class="checked ? 'translate-x-2.5' : '-translate-x-2.5'"
      aria-hidden="true"
    />
  </button>
</template>

<script setup lang="ts">
defineProps<{
  checked: boolean
  label: string
  disabled?: boolean
}>()

const emit = defineEmits<{
  'update:checked': [checked: boolean]
}>()
</script>
