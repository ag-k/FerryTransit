<template>
  <div>
    <h3 class="text-lg font-medium mb-4 text-app-fg">{{ $t('map.settings.title') }}</h3>

    <div class="space-y-4">
      <!-- Map Display Toggle -->
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm font-medium text-app-fg">
            {{ $t('map.settings.enableMap') }}
          </p>
          <p class="text-sm text-app-muted">
            {{ $t('map.settings.enableMapDesc') }}
          </p>
        </div>
        <SettingsSwitch
          data-testid="map-settings-toggle"
          :checked="settingsStore.mapEnabled"
          :label="$t('map.settings.enableMap')"
          @update:checked="settingsStore.setMapEnabled"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import SettingsSwitch from './SettingsSwitch.vue'

const settingsStore = useSettingsStore()
</script>
