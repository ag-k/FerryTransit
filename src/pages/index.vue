<template>
  <div class="container mx-auto px-4 py-6 sm:py-8 max-w-[1000px]">
    <h2 class="hidden lg:block text-2xl font-semibold mb-6 dark:text-white">{{ $t('TIMETABLE') }}</h2>

    <!-- Current status alerts -->
    <StatusAlerts class="mb-6" />

    <!-- 出発地・到着地選択 -->
    <ClientOnly>
      <TransportModeFilter
        v-if="transportModeOptions.length > 1" v-model="selectedTransportMode"
        :options="transportModeOptions" class="mb-3" />
      <TimetableForm
        :departure="departure" :arrival="arrival" :hondo-ports="hondoPorts" :dozen-ports="dozenPorts"
        :dogo-ports="dogoPorts" :allowed-location-type="selectedLocationType"
        @update:departure="handleDepartureChange" @update:arrival="handleArrivalChange" @reverse="reverseRoute" />
      <template #fallback>
        <!-- SSR時のフォールバック -->
        <div class="mb-4">
          <div class="grid md:grid-cols-12 gap-4">
            <div class="md:col-span-5">
              <label class="block text-sm font-bold mb-1 dark:text-white">{{ $t('_FROM') }}</label>
              <select
                class="w-full px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-gray-100 dark:bg-slate-700 dark:text-gray-200"
                disabled>
                <option value="">{{ $t('DEPARTURE') }}</option>
              </select>
            </div>
            <div class="md:col-span-2 text-center hidden md:block">
              <button
                type="button"
                class="px-3 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded bg-gray-100 dark:bg-slate-700 dark:text-gray-200"
                disabled>
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                  <path
                    fill-rule="evenodd"
                    d="M1 11.5a.5.5 0 0 0 .5.5h11.793l-3.147 3.146a.5.5 0 0 0 .708.708l4-4a.5.5 0 0 0 0-.708l-4-4a.5.5 0 0 0-.708.708L13.293 11H1.5a.5.5 0 0 0-.5.5zm14-7a.5.5 0 0 1-.5.5H2.707l3.147 3.146a.5.5 0 1 1-.708.708l-4-4a.5.5 0 0 1 0-.708l4-4a.5.5 0 1 1 .708.708L2.707 4H14.5a.5.5 0 0 1 .5.5z" />
                </svg>
              </button>
            </div>
            <div class="md:col-span-5">
              <label class="block text-sm font-bold mb-1 dark:text-white">{{ $t('_TO') }}</label>
              <select
                class="w-full px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-gray-100 dark:bg-slate-700 dark:text-gray-200"
                disabled>
                <option value="">{{ $t('ARRIVAL') }}</option>
              </select>
            </div>
          </div>
        </div>
      </template>
    </ClientOnly>

    <!-- 日付選択 -->
    <ClientOnly>
      <div class="mb-4">
        <div class="flex items-end gap-3">
          <div class="w-full md:w-1/3">
            <!-- 乗換案内（/transit）と同じ DatePicker 表示に統一（時刻なし） -->
            <DatePicker
              :model-value="selectedDate" :min-date="today" :aria-label="$t('DATE')" margin="none" size="compact"
              @update:model-value="handleDateChange" />
          </div>
          <!-- 地図表示ボタン（地図が非表示の時だけ表示、右端に配置） -->
          <SecondaryButton v-if="!settingsStore.mapEnabled" size="sm" class="ml-auto" @click="toggleMapDisplay">
            <svg
              xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="mr-1.5"
              viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 8.75a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
              <path
                d="M8 0a5.5 5.5 0 0 0-5.5 5.5c0 4.13 5.5 10.5 5.5 10.5s5.5-6.37 5.5-10.5A5.5 5.5 0 0 0 8 0zm0 14.09C6.28 11.74 3.5 7.98 3.5 5.5a4.5 4.5 0 0 1 9 0c0 2.48-2.78 6.24-4.5 8.59z" />
            </svg>
            {{ $t('MAP_SHOW') }}
          </SecondaryButton>
        </div>
      </div>
      <template #fallback>
        <div class="mb-4">
          <div class="w-full md:w-1/3">
            <div class="flex">
              <input
                type="date"
                :aria-label="$t('DATE')"
                class="flex-1 px-3 py-2 text-base border border-gray-300 dark:border-gray-600 rounded-l-md bg-gray-100 dark:bg-slate-700 dark:text-gray-200"
                disabled>
              <button
                type="button"
                class="px-4 py-2 text-base border border-l-0 border-gray-300 dark:border-gray-600 rounded-r-md bg-gray-100 dark:bg-slate-700 dark:text-gray-200"
                disabled>
                {{ $t('TODAY') }}
              </button>
            </div>
          </div>
        </div>
      </template>
    </ClientOnly>

    <!-- 車両乗船オプション -->
    <ClientOnly>
      <div v-if="selectedTransportMode === 'FERRY'" class="mb-4 rounded-md border border-app-border bg-app-surface px-4 py-3">
        <ToggleSwitch
          data-test="with-car-toggle"
          :checked="withCar"
          :label="$t('VIA_CAR')"
          @update:checked="handleWithCarChange"
        />
        <div v-if="withCar" class="mt-3 max-w-xs">
          <label :for="vehicleLengthSelectId" class="block text-sm font-medium text-app-muted mb-1">
            {{ $t('VEHICLE_SIZE') }}
          </label>
          <select
            :id="vehicleLengthSelectId"
            v-model.number="vehicleLengthMeters"
            data-test="vehicle-length-select"
            class="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 dark:text-white"
          >
            <option v-for="length in vehicleLengthOptions" :key="length" :value="length">
              {{ formatVehicleLengthOptionLabel(length) }}
            </option>
          </select>
        </div>
      </div>
    </ClientOnly>

    <div class="ad-timetable-layout">
      <!-- 1枠目: スマホでは時刻表の上、タブレット/PCでは左 -->
      <ClientOnly>
        <AdSlot
          :key="primaryAdSlotId"
          service-id="oki-ferry-transit"
          :slot-id="primaryAdSlotId"
          :island-id="adIslandId"
          class="ad-slot-primary"
          @resolved="handlePrimaryAdResolved"
        />
      </ClientOnly>

      <!-- 2枠目: スマホでは時刻表の下、タブレット/PCでは右 -->
      <ClientOnly>
        <AdSlot
          v-if="primaryAdResolved"
          :key="secondaryAdSlotId"
          service-id="oki-ferry-transit"
          :slot-id="secondaryAdSlotId"
          :island-id="adIslandId"
          :exclude-ad-id="primaryAdId || undefined"
          class="ad-slot-secondary"
        />
      </ClientOnly>

      <!-- 地図表示 -->
      <ClientOnly>
        <TimetableMap
          class="timetable-map-area"
          :selected-port="selectedMapPort"
          :selected-route="selectedMapRoute"
          :transport-mode="selectedMapTransportMode"
          :bus-stops="mapBusStops"
          :show-port-details="true"
          height="300px"
          @port-click="handleMapPortClick"
          @location-click="handleMapLocationClick"
          @location-set-departure="handleMapLocationSetDeparture"
          @location-set-arrival="handleMapLocationSetArrival"
          @port-set-departure="handleMapPortSetDeparture"
          @port-set-arrival="handleMapPortSetArrival"
          @route-select="handleMapRouteSelect"
        />
      </ClientOnly>

      <!-- 時刻表 -->
      <Card class="timetable-card-area overflow-hidden" padding="none">
      <div
        class="bg-gradient-to-r from-app-primary to-app-primary-2 text-white px-4 py-3 flex items-center justify-between border-b border-white/10">
        <div class="flex flex-col min-w-0">
          <div class="flex items-baseline justify-between gap-3 min-w-0">
            <h3 data-test="timetable-date-title" class="text-lg font-medium leading-tight truncate tabular-nums">
              {{ headerDateLabel }}
            </h3>
          </div>
          <p
            data-test="timetable-summary" class="text-xs text-blue-100/90 leading-tight mt-0.5 truncate"
            :title="`${$t('DATE')}: ${selectedDateString} / ${$t('_FROM')}: ${getLocationDisplayName(departure)} / ${$t('_TO')}: ${getLocationDisplayName(arrival)}`">
            <span>{{ getLocationDisplayName(departure) }}</span>
            <span class="mx-1">→</span>
            <span>{{ getLocationDisplayName(arrival) }}</span>
          </p>
        </div>
        <FavoriteButton
          v-if="departure && arrival" :type="'route'" :route="{
          departure,
          arrival,
          withCar,
          ...(withCar ? { vehicleLengthMeters } : {})
        }"
          class="text-white hover:text-yellow-300" />
      </div>
      <ClientOnly>
        <div class="p-0">
          <Alert
            v-if="statusError" :visible="true" type="warning" :dismissible="false" class="mx-4 my-3"
            data-test="timetable-status-warning" :message="$t(statusError)" />
          <div v-if="isLoading" class="text-center py-6">
            <div class="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-blue-700"></div>
            <span class="sr-only">Loading...</span>
          </div>

          <Alert
            v-else-if="error" :visible="true" type="danger" :dismissible="false" class="mx-4 my-3"
            :message="$t(error)" />

          <div
            v-else-if="filteredTimetableByMode.length === 0"
            class="text-center py-6 text-gray-500 dark:text-gray-300">
            <small v-if="!departure && !arrival">
              {{ $t('SELECT_BOTH_PORTS') }}
            </small>
            <small v-else-if="!departure">
              {{ $t('SELECT_DEPARTURE') }}
            </small>
            <small v-else-if="!arrival">
              {{ $t('SELECT_ARRIVAL') }}
            </small>
            <small v-else>
              {{ $t('NO_MATCHING_TRIPS') }}
            </small>
          </div>

          <div v-else class="overflow-x-auto">
            <table class="w-full text-base sm:text-sm min-w-[360px] border-separate border-spacing-0">
              <thead class="bg-app-surface-2/70 border-b border-app-border/70">
                <tr>
                  <th class="px-3 sm:px-4 py-3 text-left font-medium text-app-muted">{{ $t('TRANSPORT_NAME') }}
                  </th>
                  <th class="px-3 sm:px-4 py-3 text-right font-medium text-app-muted align-middle">
                    <a
                      href="#"
                      class="text-app-primary dark:text-white font-semibold inline-flex flex-col items-center justify-center gap-1 -my-1 -mx-2 touch-manipulation text-center min-h-[40px] w-fit ml-auto group"
                      @click.prevent="showPortInfo(departure)">
                      <span class="leading-tight group-hover:underline inline-flex items-center gap-2">
                        <LocationTypeIcon v-if="departure" :type="resolveLocationType(departure)" />
                        <span class="shrink-0">{{ departureLabelParts.name }}</span>
                      </span>
                      <PortBadges
                        :badges="departureLabelParts.badges"
                        class="flex flex-1 flex-wrap justify-end gap-1" />
                    </a>
                  </th>
                  <th class="px-3 sm:px-4 py-3 text-right font-medium text-app-muted align-middle">
                    <a
                      href="#"
                      class="text-app-primary dark:text-white font-semibold inline-flex flex-col items-center justify-center gap-1 -my-1 -mx-2 touch-manipulation text-center min-h-[40px] w-fit ml-auto group"
                      @click.prevent="showPortInfo(arrival)">
                      <span class="leading-tight group-hover:underline inline-flex items-center gap-2">
                        <LocationTypeIcon v-if="arrival" :type="resolveLocationType(arrival)" />
                        <span class="shrink-0">{{ arrivalLabelParts.name }}</span>
                      </span>
                      <PortBadges :badges="arrivalLabelParts.badges" class="flex flex-1 flex-wrap justify-end gap-1" />
                    </a>
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-app-border/60">
                <tr
                  v-for="trip in sortedTimetable" :key="trip.tripId"
                  class="hover:bg-app-surface-2/50 transition-colors duration-150"
                  :class="{ 'line-through opacity-60': tripStatus(trip) === 2 }">
                  <td class="px-3 sm:px-4 py-4 sm:py-3">
                    <div class="flex items-center gap-1 min-h-[20px]">
                      <button
                        v-if="tripStatus(trip) === 2" type="button" data-test="cancel-status-icon"
                        class="inline-flex items-center text-red-600 dark:text-red-300" :title="$t('OPERATION_STATUS')"
                        aria-label="運航状況を見る" @click.stop="showOperationStatus(trip.name)">
                        <svg
                          xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor"
                          viewBox="0 0 16 16">
                          <path
                            d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0zM5.354 4.646a.5.5 0 1 0-.708.708L7.293 8l-2.647 2.646a.5.5 0 0 0 .708.708L8 8.707l2.646 2.647a.5.5 0 0 0 .708-.708L8.707 8l2.647-2.646a.5.5 0 0 0-.708-.708L8 7.293 5.354 4.646z" />
                        </svg>
                      </button>
                      <button
                        v-else-if="tripStatus(trip) === 3" type="button" data-test="warning-status-icon"
                        class="inline-flex items-center text-yellow-600 dark:text-yellow-300"
                        :title="$t('OPERATION_STATUS')" aria-label="運航状況を見る"
                        @click.stop="showOperationStatus(trip.name)">
                        <svg
                          xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor"
                          viewBox="0 0 16 16">
                          <path
                            d="M8.982 1.566a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767L8.982 1.566zM8 5c.535 0 .954.462.9.995l-.35 3.507a.552.552 0 0 1-1.1 0L7.1 5.995A.905.905 0 0 1 8 5zm.002 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2z" />
                        </svg>
                      </button>
                      <button
                        v-else-if="tripStatus(trip) === 4" type="button" data-test="resumed-status-icon"
                        class="inline-flex items-center text-green-600 dark:text-green-300"
                        :title="$t('OPERATION_STATUS')" aria-label="運航状況を見る"
                        @click.stop="showOperationStatus(trip.name)">
                        <svg
                          xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor"
                          viewBox="0 0 16 16">
                          <path
                            d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0zM8.5 4.5a.5.5 0 0 0-1 0v3h-3a.5.5 0 0 0 0 1h3v3a.5.5 0 0 0 1 0v-3h3a.5.5 0 0 0 0-1h-3v-3z" />
                        </svg>
                      </button>
                      <!-- 船種全体の運航状況に変更がある場合の注意マーク（便ごとのステータスが通常の場合のみ表示） -->
                      <button
                        v-else-if="getShipStatusAlert(trip.name)" type="button" data-test="ship-status-alert-icon"
                        class="inline-flex items-center" :class="{
                          'text-red-600 dark:text-red-300': getShipStatusAlert(trip.name)?.severity === 'danger',
                          'text-yellow-600 dark:text-yellow-300': getShipStatusAlert(trip.name)?.severity === 'warning',
                          'text-green-600 dark:text-green-300': getShipStatusAlert(trip.name)?.severity === 'info'
                        }" :title="$t('OPERATION_STATUS')" aria-label="運航状況を見る"
                        @click.stop="showOperationStatus(trip.name)">
                        <svg
                          xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="currentColor"
                          viewBox="0 0 16 16">
                          <path
                            d="M8.982 1.566a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767L8.982 1.566zM8 5c.535 0 .954.462.9.995l-.35 3.507a.552.552 0 0 1-1.1 0L7.1 5.995A.905.905 0 0 1 8 5zm.002 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2z" />
                        </svg>
                      </button>
                      <a
                        href="#" data-test="transport-details-link"
                        class="text-app-primary dark:text-white hover:underline font-medium inline-block py-1 -my-1 px-2 -mx-2 touch-manipulation"
                        @click.prevent="showShipInfo(trip.name)">
                        {{ getTripTransportLabel(trip) }}
                      </a>
                    </div>
                    <p v-if="formatTripMeta(trip)" class="text-xs text-app-muted mt-1">
                      {{ formatTripMeta(trip) }}
                    </p>
                    <p v-if="withCar" data-test="timetable-vehicle-fare" class="text-xs text-app-muted mt-1">
                      {{ $t('VEHICLE_FARE_WITH_DRIVER') }}:
                      {{ formatVehicleFare(getTripVehicleFare(trip)) }}
                    </p>
                  </td>
                  <td class="px-3 sm:px-4 py-4 sm:py-3 font-mono tabular-nums text-right text-app-fg">
                    {{ formatTime(trip.departureTime) }}
                    <span v-if="trip.departureLabel" class="block text-app-muted text-xs sm:text-xs mt-0.5">
                      {{ $t(trip.departureLabel) }}
                    </span>
                  </td>
                  <td class="px-3 sm:px-4 py-4 sm:py-3 font-mono tabular-nums text-right text-app-fg">
                    {{ formatTime(trip.arrivalTime) }}
                    <span v-if="trip.arrivalLabel" class="block text-app-muted text-xs sm:text-xs mt-0.5">
                      {{ $t(trip.arrivalLabel) }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <template #fallback>
          <div class="p-0">
            <div class="text-center py-6 text-gray-500 dark:text-gray-300">
              <small>読み込み中...</small>
            </div>
          </div>
        </template>
      </ClientOnly>

      <!-- 時刻表最終取得日 -->
      <div v-if="ferryStore.lastFetchTime" class="px-4 py-3 bg-app-surface-2/70 border-t border-app-border/70">
        <p class="text-xs text-app-muted text-center">
          {{ $t('TIMETABLE_LAST_UPDATE') }}: {{ formatDateTime(ferryStore.lastFetchTime) }}
        </p>
      </div>

      <!-- 乗換を含むルートを検索ボタン -->
      <div v-if="showTransferSearchButton" class="px-4 py-3 bg-app-surface-2/70 border-t border-app-border/70">
        <PrimaryButton type="button" data-test="transfer-search-button" block size="md" @click="navigateToTransit">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
              d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
          </svg>
          {{ $t('SEARCH_WITH_TRANSFER') }}
        </PrimaryButton>
      </div>
      </Card>

      <!-- 画像広告: 時刻表の後ろだけに表示 -->
      <ClientOnly>
        <AdSlot
          :key="timetableImageAdSlotId"
          service-id="oki-ferry-transit"
          :slot-id="timetableImageAdSlotId"
          :island-id="adIslandId"
          class="ad-slot-image"
        />
      </ClientOnly>
    </div>

    <!-- モーダル -->
    <ClientOnly>
      <CommonShipModal
        v-model:visible="modalVisible" :title="modalTitle" :type="modalType" :ship-id="modalShipId"
        :port-id="modalPortId" :port-zoom="modalPortZoom" :content="modalContent"
        :show-route-set-actions="modalType === 'port'" @set-departure="handleModalPortSetDeparture"
        @set-arrival="handleModalPortSetArrival" />
      <OperationStatusModal v-model:visible="operationStatusModalVisible" :ship-name="operationStatusShipName" />
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, computed, watch, unref } from 'vue'
import { useHead, useI18n, useRoute, useRouter, useLocalePath } from '#imports'
import { useFerryStore } from '@/stores/ferry'
import { useFareStore } from '@/stores/fare'
import { useHistoryStore } from '@/stores/history'
import { useSettingsStore } from '@/stores/settings'
import { useFerryData } from '@/composables/useFerryData'
import AdSlot from '@/components/ads/AdSlot.vue'
import { getFerryAdSlotId, resolveAdIslandId } from '@/utils/adIsland'
import FavoriteButton from '@/components/favorites/FavoriteButton.vue'
import PortBadges from '@/components/common/PortBadges.vue'
import TimetableMap from '@/components/map/TimetableMap.vue'
import StatusAlerts from '@/components/common/StatusAlerts.vue'
import OperationStatusModal from '@/components/common/OperationStatusModal.vue'
import DatePicker from '@/components/common/DatePicker.vue'
import Card from '@/components/common/Card.vue'
import Alert from '@/components/common/Alert.vue'
import PrimaryButton from '@/components/common/PrimaryButton.vue'
import SecondaryButton from '@/components/common/SecondaryButton.vue'
import TransportModeFilter from '@/components/common/TransportModeFilter.vue'
import ToggleSwitch from '@/components/common/ToggleSwitch.vue'
import LocationTypeIcon from '@/components/common/LocationTypeIcon.vue'
import { formatDateYmdJst, getJstDateParts } from '@/utils/jstDate'
import { getPortMapZoom } from '@/utils/portMapZoom'
import { getLocationTypeForCode, loadBusTripsForRoute } from '@/utils/gtfsBusTimetable'
import { useTodayRollover } from '@/composables/useTodayRollover'
import type { LocationType, TransportMode, Trip } from '@/types'
import type { BusStopLocation } from '@/utils/gtfsBusTimetable'
import {
  DEFAULT_VEHICLE_LENGTH_METERS,
  VEHICLE_LENGTH_OPTIONS,
  calculateVehicleFareForShip,
  getVehicleLengthLabelKey,
  isOkiKisenVehicleFerry,
  isVehicleSearchShip,
  normalizeVehicleLengthMeters
} from '@/utils/vehicleFare'

// Store and composables
const ferryStore = useFerryStore()
const fareStore = useFareStore()
const historyStore = useHistoryStore()
const settingsStore = useSettingsStore()
const {
  filteredTimetable,
  getTripStatus,
  selectedDate,
  departure,
  arrival,
  isLoading,
  error,
  statusError,
  hondoPorts,
  dozenPorts,
  dogoPorts,
  initializeData
} = useFerryData()

// State
const modalVisible = ref(false)
const modalTitle = ref('')
const modalType = ref<'ship' | 'port'>('ship')
const modalShipId = ref('')
const modalPortId = ref('')
const modalPortZoom = ref(getPortMapZoom())
const modalContent = ref('')
const selectedMapPort = ref<string>('')
const selectedMapRoute = ref<{ from: string; to: string } | undefined>()
const operationStatusModalVisible = ref(false)
const operationStatusShipName = ref('')
const withCar = ref(false)
const vehicleLengthMeters = ref(DEFAULT_VEHICLE_LENGTH_METERS)
const vehicleLengthSelectId = 'timetable-vehicle-length-select'
const vehicleLengthOptions = VEHICLE_LENGTH_OPTIONS
const directBusTimetable = ref<Trip[]>([])
const primaryAdId = ref<string | null>(null)
const primaryAdResolved = ref(false)

const adIslandId = computed(() => resolveAdIslandId([departure.value, arrival.value]))
const primaryAdSlotId = computed(() => getFerryAdSlotId('primary', adIslandId.value))
const secondaryAdSlotId = computed(() => getFerryAdSlotId('secondary', adIslandId.value))
const timetableImageAdSlotId = computed(() => getFerryAdSlotId('timetable-image', adIslandId.value))

watch(adIslandId, () => {
  primaryAdId.value = null
  primaryAdResolved.value = false
})

const handlePrimaryAdResolved = (adId: string | null): void => {
  primaryAdId.value = adId
  primaryAdResolved.value = true
}
let directBusTimetableRequestId = 0

const {
  today,
  selectDate: selectTimetableDate,
  selectExplicitDate: selectExplicitTimetableDate
} = useTodayRollover({
  selectedDate,
  setSelectedDate: date => ferryStore.setSelectedDate(date)
})

// Computed properties
const selectedDateString = computed(() => {
  // JST基準で日付を取得（海外端末でも常にJST表示）
  return formatDateYmdJst(selectedDate.value)
})

const { locale, t } = useI18n()
const localePath = useLocalePath()
const headerDateLabel = computed(() => {
  const { year, month, day } = getJstDateParts(selectedDate.value)
  // JSTの暦日を UTC の Date として組み立てて曜日を安定取得
  const weekdayIndex = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const weekdayJa = ['日', '月', '火', '水', '木', '金', '土'][weekdayIndex] ?? ''
  const weekdayEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekdayIndex] ?? ''
  const isJa = String(locale.value || 'ja').startsWith('ja')
  const weekday = isJa ? weekdayJa : weekdayEn
  return `${selectedDateString.value}(${weekday})`
})

const getPortLabelParts = (port?: string) => {
  const label = port ? (ferryStore.getLocationLabel(port) || String(t(port))) : '-'
  const parenRegex = /[（(]([^）)]+)[）)]/g
  const badges: string[] = []

  let match = parenRegex.exec(label)
  while (match) {
    const value = match[1]?.trim()
    if (value) badges.push(value)
    match = parenRegex.exec(label)
  }

  const name = label.replace(parenRegex, '').replace(/\s+/g, ' ').trim()

  return {
    name: name || label.trim(),
    badges
  }
}

const getLocationDisplayName = (locationId?: string) => {
  return getPortLabelParts(locationId).name
}

const resolveLocationType = (value?: string): LocationType => getLocationTypeForCode(value)

const departureLabelParts = computed(() => getPortLabelParts(departure.value))
const arrivalLabelParts = computed(() => getPortLabelParts(arrival.value))

const todayString = computed(() => {
  // JST基準で本日の日付を取得（海外端末でも常にJST）
  return formatDateYmdJst(today.value)
})

type TransportModeFilterValue = TransportMode | 'ALL'

const normalizeTransportMode = (mode?: TransportMode | string): TransportMode => {
  if (mode === 'BUS' || mode === 'AIR' || mode === 'FERRY') return mode
  return 'FERRY'
}

const transportModeOptions = computed<TransportMode[]>(() => ['FERRY', 'BUS', 'AIR'])

const selectedTransportMode = ref<TransportModeFilterValue>('FERRY')

const isRouteCompatibleWithMode = (mode: TransportModeFilterValue, locations: string[]): boolean => {
  if (mode === 'ALL' || locations.length === 0) return true

  const locationTypes = locations.map(locationId => getLocationTypeForCode(locationId))
  if (mode === 'FERRY') return locationTypes.every(type => type === 'PORT')
  if (mode === 'AIR') return locationTypes.every(type => type === 'AIRPORT')
  return locationTypes.every(type => type === 'STOP')
}

watch(transportModeOptions, (options) => {
  if (!options.length) {
    selectedTransportMode.value = 'ALL'
    return
  }
  if (!options.includes(selectedTransportMode.value as TransportMode)) {
    selectedTransportMode.value = options[0] ?? 'ALL'
  }
})

const preferredTransportModeForRoute = computed<TransportMode>(() => {
  const selectedLocations = [departure.value, arrival.value].filter(Boolean)

  // モードタブの明示選択で互換性のない経路をクリアした直後は、
  // 空の経路からFERRYへ戻さずユーザーの選択を維持する。
  if (selectedLocations.length === 0) {
    return selectedTransportMode.value === 'ALL' ? 'FERRY' : selectedTransportMode.value
  }

  if (
    selectedTransportMode.value !== 'ALL' &&
    isRouteCompatibleWithMode(selectedTransportMode.value, selectedLocations)
  ) {
    return selectedTransportMode.value
  }

  const locationTypes = selectedLocations.map(locationId => getLocationTypeForCode(locationId))
  if (locationTypes.includes('STOP') || new Set(locationTypes).size > 1) return 'BUS'
  if (locationTypes.every(type => type === 'AIRPORT')) return 'AIR'
  return 'FERRY'
})

watch([preferredTransportModeForRoute, transportModeOptions], ([preferredMode, options]) => {
  if (options.includes(preferredMode)) {
    selectedTransportMode.value = preferredMode
  }
}, { immediate: true })

const selectedLocationType = computed<LocationType | 'ALL'>(() => {
  if (selectedTransportMode.value === 'BUS') return 'STOP'
  if (selectedTransportMode.value === 'AIR') return 'AIRPORT'
  return 'PORT'
})

const selectedMapTransportMode = computed<Extract<TransportMode, 'FERRY' | 'BUS' | 'AIR'>>(() => {
  if (selectedTransportMode.value === 'BUS') return 'BUS'
  if (selectedTransportMode.value === 'AIR') return 'AIR'
  return 'FERRY'
})

const mapBusStops = computed<BusStopLocation[]>(() => {
  return Object.values(ferryStore.busStopLocations ?? {})
})

const getTimetableTripDedupKey = (trip: Trip): string => {
  return [
    normalizeTransportMode(trip.mode),
    trip.name,
    trip.serviceId ?? '',
    trip.vehicleId ?? '',
    trip.departure,
    trip.departureTime,
    trip.arrival,
    trip.arrivalTime,
    trip.via ?? ''
  ].join('|')
}

const timetableWithDirectBus = computed<Trip[]>(() => {
  if (directBusTimetable.value.length === 0) {
    return filteredTimetable.value
  }

  const seen = new Set(filteredTimetable.value.map(getTimetableTripDedupKey))
  const additions = directBusTimetable.value.filter((trip) => {
    const key = getTimetableTripDedupKey(trip)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  return [...filteredTimetable.value, ...additions]
})

const filteredTimetableByMode = computed(() => {
  let trips = timetableWithDirectBus.value

  if (selectedTransportMode.value !== 'ALL' && transportModeOptions.value.length > 0) {
    trips = trips.filter((trip) => normalizeTransportMode(trip.mode) === selectedTransportMode.value)
  }

  if (withCar.value) {
    trips = trips.filter((trip) => isVehicleSearchShip(trip.name))
  }

  return trips
})

watch([departure, arrival, selectedDateString, withCar], async ([from, to, dateString, vehicleEnabled]) => {
  const requestId = ++directBusTimetableRequestId
  directBusTimetable.value = []

  if (
    vehicleEnabled ||
    !from ||
    !to ||
    getLocationTypeForCode(from) !== 'STOP' ||
    getLocationTypeForCode(to) !== 'STOP'
  ) {
    return
  }

  try {
    const trips = await loadBusTripsForRoute(from, to, dateString)
    if (requestId === directBusTimetableRequestId) {
      directBusTimetable.value = trips
    }
  } catch {
    if (requestId === directBusTimetableRequestId) {
      directBusTimetable.value = []
    }
  }
}, { immediate: true })

const sortedTimetable = computed(() => {
  return [...filteredTimetableByMode.value].sort((a, b) => {
    // 時刻を "H:mm" から "HH:mm" 形式に正規化
    const normalizeTime = (time: string | Date): string => {
      if (time instanceof Date) {
        const hh = String(time.getHours()).padStart(2, '0')
        const mm = String(time.getMinutes()).padStart(2, '0')
        return `${hh}:${mm}`
      }
      const raw = String(time ?? '')
      const [hours = '0', minutes = '0'] = raw.split(':')
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
    }

    const timeA = new Date(`2000-01-01T${normalizeTime(a.departureTime)}`).getTime()
    const timeB = new Date(`2000-01-01T${normalizeTime(b.departureTime)}`).getTime()
    return timeA - timeB
  })
})

const formatTripMeta = (trip: Trip) => {
  const flightNumber = normalizeTransportMode(trip.mode) === 'AIR' ? trip.vehicleId : ''
  const parts = [
    flightNumber ? `${t('SEGMENT.FLIGHT')}: ${flightNumber}` : '',
    trip.platform ? `${t('SEGMENT.PLATFORM')}: ${trip.platform}` : '',
    trip.terminal ? `${t('SEGMENT.TERMINAL')}: ${trip.terminal}` : '',
    trip.gate ? `${t('SEGMENT.GATE')}: ${trip.gate}` : '',
    trip.name === 'OKI_AIRPORT_BUS' ? t('OKI_AIRPORT_BUS_DEPARTURE_NOTE') : ''
  ].filter(Boolean)
  return parts.join(' / ')
}

const getTripTransportLabel = (trip: Trip) => {
  if (normalizeTransportMode(trip.mode) === 'BUS') {
    const routeName = trip.via || t(trip.name)
    const busName = getBusTransportName(trip.name)
    if (!trip.via) return busName
    return `${busName}（${routeName}）`
  }
  if (normalizeTransportMode(trip.mode) === 'AIR') {
    return String(t(trip.name))
  }
  return t(trip.name)
}

const getBusTransportName = (name: string) => {
  const translated = String(t(name))
  if (translated !== name) return translated
  if (name === 'AMA_TOWN_BUS') return '海士町路線バス'
  if (name === 'NISHINOSHIMA_TOWN_BUS') return '西ノ島町営バス'
  if (name === 'CHIBU_VILLAGE_BUS') return '知夫村営バス'
  if (name === 'OKI_ICHIBATA_BUS') return '隠岐一畑交通'
  if (name === 'OKINOSHIMA_TOWN_BUS') return '隠岐の島町営バス'
  if (name === 'ICHIBATA_BUS_CONNECTION') return '一畑バス 隠岐汽船接続バス'
  if (name === 'HATSUMI_BUS_CONNECTION') return 'はつみ交通 隠岐汽船連絡バス'
  if (name === 'OKI_AIRPORT_BUS') return '隠岐空港連絡バス'
  return translated
}

const formatVehicleLengthOptionLabel = (length: number) => {
  const key = getVehicleLengthLabelKey(length)
  return key ? t(key) : t('VEHICLE_LENGTH_METERS', { meters: length })
}

const formatVehicleFare = (fare: number | null) => {
  return typeof fare === 'number' && fare > 0
    ? `¥${fare.toLocaleString()}`
    : t('FARE_UNAVAILABLE')
}

const getFarePortVariants = (port: string): string[] => {
  if (port === 'HONDO') return ['HONDO', 'HONDO_SHICHIRUI', 'HONDO_SAKAIMINATO']
  if (port === 'HONDO_SHICHIRUI' || port === 'HONDO_SAKAIMINATO') return [port, 'HONDO']
  return [port]
}

const getTripFareRoute = (trip: Trip) => {
  const departures = getFarePortVariants(trip.departure)
  const arrivals = getFarePortVariants(trip.arrival)

  for (const dep of departures) {
    for (const arr of arrivals) {
      const route = fareStore.getFareByRoute(dep, arr, {
        date: selectedDate.value,
        vesselType: 'ferry'
      })
      if (route) return route
    }
  }

  return undefined
}

const getTripVehicleFare = (trip: Trip) => {
  if (!withCar.value || !fareStore.fareMaster || !isVehicleSearchShip(trip.name)) {
    return null
  }

  const fareRoute = isOkiKisenVehicleFerry(trip.name)
    ? getTripFareRoute(trip)
    : undefined

  return calculateVehicleFareForShip(
    trip.name,
    fareRoute,
    fareStore.fareMaster,
    vehicleLengthMeters.value
  )
}

const saveCurrentTimetableHistory = () => {
  if (!departure.value || !arrival.value) {
    return
  }

  historyStore.addSearchHistory({
    type: 'timetable',
    departure: departure.value,
    arrival: arrival.value,
    date: selectedDate.value,
    withCar: withCar.value,
    ...(withCar.value ? { vehicleLengthMeters: vehicleLengthMeters.value } : {})
  })
}

const handleWithCarChange = (value: boolean) => {
  withCar.value = value
  saveCurrentTimetableHistory()
}

watch(withCar, async (enabled) => {
  if (enabled) {
    await fareStore.loadFareMaster()
  }
})

watch(selectedTransportMode, (mode) => {
  if (mode !== 'FERRY' && withCar.value) {
    withCar.value = false
  }

  const selectedLocations = [departure.value, arrival.value].filter(Boolean)
  if (mode === 'BUS' && !isRouteCompatibleWithMode(mode, selectedLocations)) {
    ferryStore.setDeparture('')
    ferryStore.setArrival('')
    return
  }

  const allowedType = mode === 'BUS'
    ? 'STOP'
    : mode === 'AIR'
      ? 'AIRPORT'
      : 'PORT'
  if (departure.value && getLocationTypeForCode(departure.value) !== allowedType) {
    ferryStore.setDeparture('')
  }
  if (arrival.value && getLocationTypeForCode(arrival.value) !== allowedType) {
    ferryStore.setArrival('')
  }
})

watch(vehicleLengthMeters, () => {
  if (withCar.value) {
    saveCurrentTimetableHistory()
  }
})

// 島前3島間のルートかどうかを判定
const isDozenRoute = computed(() => {
  const dozenPorts = ['BEPPU', 'HISHIURA', 'KURI']
  return departure.value && arrival.value &&
    dozenPorts.includes(departure.value) &&
    dozenPorts.includes(arrival.value) &&
    departure.value !== arrival.value
})

// 乗換を含むルートを検索ボタンを表示するかどうか
const showTransferSearchButton = computed(() => {
  return departure.value && arrival.value && !isDozenRoute.value
})

// Methods
const handleDateChange = (newDate: Date) => {
  selectTimetableDate(newDate)

  // Add to search history if route is selected
  if (departure.value && arrival.value) {
    historyStore.addSearchHistory({
      type: 'timetable',
      departure: departure.value,
      arrival: arrival.value,
      date: newDate,
      withCar: withCar.value,
      ...(withCar.value ? { vehicleLengthMeters: vehicleLengthMeters.value } : {})
    })
  }
}

const handleDepartureChange = (value: string) => {
  ferryStore.setDeparture(value)

  // Add to search history if both ports are selected
  if (value && arrival.value) {
    historyStore.addSearchHistory({
      type: 'timetable',
      departure: value,
      arrival: arrival.value,
      date: selectedDate.value,
      withCar: withCar.value,
      ...(withCar.value ? { vehicleLengthMeters: vehicleLengthMeters.value } : {})
    })
  }
}

const handleArrivalChange = (value: string) => {
  ferryStore.setArrival(value)

  // Add to search history if both ports are selected
  if (departure.value && value) {
    historyStore.addSearchHistory({
      type: 'timetable',
      departure: departure.value,
      arrival: value,
      date: selectedDate.value,
      withCar: withCar.value,
      ...(withCar.value ? { vehicleLengthMeters: vehicleLengthMeters.value } : {})
    })
  }
}

const reverseRoute = () => {
  const temp = departure.value
  ferryStore.setDeparture(arrival.value)
  ferryStore.setArrival(temp)

  // Add to search history after reversing
  if (departure.value && arrival.value) {
    historyStore.addSearchHistory({
      type: 'timetable',
      departure: arrival.value,
      arrival: departure.value,
      date: selectedDate.value,
      withCar: withCar.value,
      ...(withCar.value ? { vehicleLengthMeters: vehicleLengthMeters.value } : {})
    })
  }
}

const formatTime = (time: string | Date) => {
  if (time instanceof Date) {
    const hh = String(time.getHours()).padStart(2, '0')
    const mm = String(time.getMinutes()).padStart(2, '0')
    return `${hh}:${mm}`
  }
  return String(time ?? '').substring(0, 5)
}

const formatDateTime = (date: Date | string | null | undefined) => {
  if (!date) return '-'
  const dateObj = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(dateObj.getTime())) return '-'
  return dateObj.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const tripStatus = (trip: any) => {
  // 当日(JST)以外は「運航状況（ライブ）」や alerts を結果に反映しない
  // （未来/過去日に今日の欠航情報が混ざるのを防ぐ）
  if (selectedDateString.value !== todayString.value) {
    return Number(trip?.status ?? 0) || 0
  }

  const alerts = (unref((ferryStore as any)?.alerts) ?? []) as any[]
  // JST基準で日付を取得（海外端末でも常にJST）
  const tripDate = formatDateYmdJst(selectedDate.value)

  // Check if this trip has any alerts
  const hasAlert = Array.isArray(alerts) && alerts.some(alert => {
    return alert.date === tripDate &&
      alert.shipName === trip.name &&
      alert.departureTime === trip.departureTime
  })

  if (hasAlert) {
    const alert = alerts.find(a =>
      a.date === tripDate &&
      a.shipName === trip.name &&
      a.departureTime === trip.departureTime
    )
    return alert?.status ?? getTripStatus(trip)
  }

  // アラートが無い場合は、時刻表データ/運航状況から判定（trip.status=2 も反映）
  return getTripStatus(trip)
}

// 船種の運航状況に変更があるかチェック（当日のみ）
const getShipStatusAlert = (shipName: string): { hasAlert: boolean; severity: 'warning' | 'danger' | 'info' } | null => {
  // 当日以外は表示しない
  if (selectedDateString.value !== todayString.value) {
    return null
  }

  const status = ferryStore?.shipStatus
  if (!status) return null

  // いそかぜ
  if (shipName === 'ISOKAZE') {
    if (status.isokaze?.status && status.isokaze.status !== 0) {
      // status: 1=全便欠航, 2=部分欠航, 3=変更, 4=運航再開
      if (status.isokaze.status === 1) return { hasAlert: true, severity: 'danger' }
      if (status.isokaze.status === 4) return { hasAlert: true, severity: 'info' }
      return { hasAlert: true, severity: 'warning' }
    }
    return null
  }

  // フェリーどうぜん
  if (shipName === 'FERRY_DOZEN') {
    if (status.dozen?.status && status.dozen.status !== 0) {
      if (status.dozen.status === 1) return { hasAlert: true, severity: 'danger' }
      if (status.dozen.status === 4) return { hasAlert: true, severity: 'info' }
      return { hasAlert: true, severity: 'warning' }
    }
    return null
  }

  // 隠岐汽船フェリー（おき、しらしま、くにが）
  if (['FERRY_OKI', 'FERRY_SHIRASHIMA', 'FERRY_KUNIGA'].includes(shipName)) {
    const ferryState = status.ferry?.ferryState || status.ferry?.ferry_state
    if (ferryState && !['定期運航', '通常運航', '平常運航', 'Normal Operation', 'Normal Service'].includes(ferryState)) {
      if (ferryState.includes('欠航') || ferryState.includes('Cancelled') || ferryState.includes('Canceled')) {
        return { hasAlert: true, severity: 'danger' }
      }
      return { hasAlert: true, severity: 'warning' }
    }
    return null
  }

  // レインボージェット
  if (shipName === 'RAINBOWJET') {
    const fastFerryState = status.ferry?.fastFerryState || status.ferry?.fast_ferry_state
    if (fastFerryState && !['定期運航', '通常運航', '平常運航', 'Normal Operation', 'Normal Service'].includes(fastFerryState)) {
      if (fastFerryState.includes('欠航') || fastFerryState.includes('Cancelled') || fastFerryState.includes('Canceled')) {
        return { hasAlert: true, severity: 'danger' }
      }
      return { hasAlert: true, severity: 'warning' }
    }
    return null
  }

  return null
}

const showShipInfo = (shipName: string) => {
  modalTitle.value = t(shipName)
  modalType.value = 'ship'
  modalShipId.value = shipName
  modalPortId.value = ''
  modalPortZoom.value = getPortMapZoom()
  modalVisible.value = true
}

const showPortInfo = (portName: string) => {
  modalTitle.value = getLocationDisplayName(portName)
  modalType.value = 'port'
  modalShipId.value = ''
  modalPortId.value = portName
  // 港ごとの表示内容に合わせたズーム値を適用
  modalPortZoom.value = getPortMapZoom(portName)
  // 旧 iframe は廃止。互換用に content は空にしておく
  modalContent.value = ''
  modalVisible.value = true
}

const handleMapPortClick = (port: any) => {
  // 地図上の港がクリックされたら、その港を出発地または到着地に設定
  if (!departure.value) {
    handleDepartureChange(port.id)
  } else if (!arrival.value && port.id !== departure.value) {
    handleArrivalChange(port.id)
  }
}

const handleMapLocationClick = (_location: { id: string; type: LocationType }) => {}

const handleMapLocationSetDeparture = (location: { id: string; type: LocationType }) => {
  if (location.type !== 'STOP' && location.type !== 'AIRPORT') return
  handleDepartureChange(location.id)
}

const handleMapLocationSetArrival = (location: { id: string; type: LocationType }) => {
  if (location.type !== 'STOP' && location.type !== 'AIRPORT') return
  handleArrivalChange(location.id)
}

const handleMapPortSetDeparture = (portId: string) => {
  handleDepartureChange(portId)
}

const handleMapPortSetArrival = (portId: string) => {
  handleArrivalChange(portId)
}

const handleModalPortSetDeparture = (portId: string) => {
  handleDepartureChange(portId)
  modalVisible.value = false
}

const handleModalPortSetArrival = (portId: string) => {
  handleArrivalChange(portId)
  modalVisible.value = false
}

const handleMapRouteSelect = (route: { from: string; to: string }) => {
  // 地図上の航路が選択されたら、出発地と到着地を設定
  handleDepartureChange(route.from)
  handleArrivalChange(route.to)
}

// 地図表示の切り替え
const toggleMapDisplay = () => {
  // NOTE: テスト用の global 宣言や Pinia plugin の型拡張の影響で actions が型上見えない場合があるため any 経由で呼ぶ
  ; (settingsStore as any).setMapEnabled(!settingsStore.mapEnabled)
}

// 乗換案内画面に遷移
const navigateToTransit = () => {
  if (!departure.value || !arrival.value) {
    return
  }

  const router = useRouter()
  // ローカル時間で日付を取得（UTC変換によるずれを防ぐ）
  const year = selectedDate.value.getFullYear()
  const month = String(selectedDate.value.getMonth() + 1).padStart(2, '0')
  const day = String(selectedDate.value.getDate()).padStart(2, '0')
  const dateStr = `${year}-${month}-${day}`

  router.push({
    path: localePath('/transit'),
    query: {
      departure: departure.value,
      arrival: arrival.value,
      date: dateStr,
      time: '00:00',
      ...(withCar.value ? {
        withCar: '1',
        vehicleLengthMeters: String(vehicleLengthMeters.value)
      } : {})
    }
  })
}

// 運航状況モーダルを表示
const showOperationStatus = (shipName: string) => {
  operationStatusShipName.value = shipName
  operationStatusModalVisible.value = true
}

// Watchers
watch([departure, arrival], async ([newDeparture, newArrival], [_oldDeparture, _oldArrival]) => {
  // 両方選択されている場合は、一旦ルートをクリアしてから再描画
  if (newDeparture && newArrival) {
    const current = selectedMapRoute.value
    const isDifferent = !current || current.from !== newDeparture || current.to !== newArrival
    if (isDifferent) {
      // まず既存のルートをクリア
      selectedMapRoute.value = undefined
      selectedMapPort.value = ''
      await nextTick()
    }
    // 新しいルートを描画
    selectedMapRoute.value = { from: newDeparture, to: newArrival }
    selectedMapPort.value = ''
    return
  }

  // 片方のみ選択時はルートをクリアし、選択中の港だけ強調
  if (newDeparture) {
    selectedMapRoute.value = undefined
    selectedMapPort.value = newDeparture
    return
  }
  if (newArrival) {
    selectedMapRoute.value = undefined
    selectedMapPort.value = newArrival
    return
  }

  // どちらも未選択
  selectedMapRoute.value = undefined
  selectedMapPort.value = ''
}, { immediate: true })

// Initialize data on mount
onMounted(async () => {
  const route = useRoute()

  // URLパラメータから設定
  if (route.query.departure && ferryStore) {
    ferryStore.setDeparture(route.query.departure as string)
  }
  if (route.query.arrival && ferryStore) {
    ferryStore.setArrival(route.query.arrival as string)
  }

  if (route.query.date && ferryStore) {
    const value = String(route.query.date)
    const [yearPart, monthPart, dayPart] = value.split('-')
    const year = Number(yearPart)
    const month = Number(monthPart)
    const day = Number(dayPart)
    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(day) &&
      month >= 1 && month <= 12 &&
      day >= 1 && day <= 31
    ) {
      selectExplicitTimetableDate(new Date(year, month - 1, day))
    }
  }

  if (route.query.withCar === '1') {
    withCar.value = true
  }
  if (route.query.vehicleLengthMeters) {
    vehicleLengthMeters.value = normalizeVehicleLengthMeters(String(route.query.vehicleLengthMeters))
  }

  if (ferryStore && ferryStore.timetableData.length === 0) {
    await initializeData()
  }
})

// Page metadata
useHead({
  title: `${t('TIMETABLE')} - ${t('TITLE')}`
})
</script>

<style scoped>
.ad-timetable-layout {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas:
    "primary"
    "map"
    "timetable"
    "secondary"
    "image";
}

.ad-slot-primary {
  grid-area: primary;
  min-width: 0;
  margin-bottom: 1rem;
}

.ad-slot-secondary {
  grid-area: secondary;
  min-width: 0;
  margin-top: 1rem;
}

.timetable-map-area {
  grid-area: map;
  min-width: 0;
}

.timetable-card-area {
  grid-area: timetable;
  min-width: 0;
}

.ad-slot-image {
  grid-area: image;
  min-width: 0;
  width: 100%;
  max-width: 640px;
  margin: 1rem auto 0;
}

@media (min-width: 768px) {
  .ad-timetable-layout {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-areas:
      "primary secondary"
      "map map"
      "timetable timetable"
      "image image";
    column-gap: 1rem;
  }

  .ad-slot-primary,
  .ad-slot-secondary {
    margin-top: 0;
    margin-bottom: 1rem;
  }
}
</style>
