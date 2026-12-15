import { defineStore } from "pinia";
import { Capacitor } from "@capacitor/core";
import { useFirebaseStorage } from "@/composables/useFirebaseStorage";
import type { Trip, ShipStatus, FerryStatus, SightseeingStatus, ShipStatusStoreState } from "@/types";
import { createLogger } from "~/utils/logger";
import {
  formatDateYmdJst,
  getTodayJstMidnight,
  parseYmdAsJstMidnight,
  addDaysJst,
} from "@/utils/jstDate";
import { buildStorageObjectDownloadUrl } from "@/utils/firebaseStorageUrl";
import {
  type BusStopRouteFilter,
  type BusStopLocation,
  getLocationTypeForCode,
  isTripActiveOnDate,
  loadBusStopRouteFiltersIndex,
  loadBusStopsIndex,
} from "@/utils/gtfsBusTimetable";
import { AIRPORT_LABELS, AIRPORTS } from "@/data/air";

// Port and Ship interfaces
interface Port {
  PORT_ID: string;
  PLACE_NAME_JA: string;
  PLACE_NAME_EN: string;
  island_ja: string;
  island_en: string;
}

interface Ship {
  SHIP_ID: string;
  SHIP_NAME_JA: string;
  SHIP_NAME_EN: string;
}

// JST基準で日付をYYYY-MM-DD形式の文字列に変換（端末TZに依存しない）
const formatDateLocal = (date: Date): string => {
  return formatDateYmdJst(date);
};

const TIMETABLE_STORAGE_PATH = "data/timetable.json";
const TIMETABLE_CACHE_KEY = "rawTimetable";
const SHIP_STATUS_CACHE_KEY = "shipStatusCache";
const SHIP_STATUS_FETCH_TIME_KEY = "shipStatusFetchTime";
const SHIP_STATUS_FETCH_TIMEOUT_MS = 10_000;
const NATIVE_STORAGE_SDK_TIMEOUT_MS = 5000;
const NORMAL_FERRY_OPERATION_STATES = new Set(["定期運航", "通常運航"]);

const isNormalFerryOperationState = (state: unknown): boolean => {
  if (typeof state !== "string") {
    return false;
  }
  return NORMAL_FERRY_OPERATION_STATES.has(state.trim());
};

const toLoggableError = (error: unknown): Record<string, unknown> => {
  if (error instanceof Error) {
    const enriched = error as Error & {
      code?: string | number;
      status?: number;
      statusCode?: number;
      response?: {
        status?: number;
        statusText?: string;
      };
      cause?: unknown;
    };

    const summary: Record<string, unknown> = {
      name: error.name,
      message: error.message,
    };

    if (enriched.code !== undefined) summary.code = enriched.code;
    if (typeof enriched.status === "number") summary.status = enriched.status;
    if (typeof enriched.statusCode === "number") summary.statusCode = enriched.statusCode;
    if (typeof enriched.response?.status === "number") summary.responseStatus = enriched.response.status;
    if (typeof enriched.response?.statusText === "string") {
      summary.responseStatusText = enriched.response.statusText;
    }

    if (enriched.cause instanceof Error) {
      summary.cause = {
        name: enriched.cause.name,
        message: enriched.cause.message,
      };
    } else if (enriched.cause !== undefined) {
      summary.cause = String(enriched.cause);
    }

    return summary;
  }

  if (typeof error === "object" && error !== null) {
    return { error };
  }

  return {
    error: String(error),
  };
};

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> => {
  let timerId: ReturnType<typeof setTimeout> | null = null;

  try {
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timerId = setTimeout(() => {
        reject(new Error(`${label} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId) {
      clearTimeout(timerId);
    }
  }
};

const isNativeClientPlatform = (): boolean => {
  if (!process.client) {
    return false;
  }

  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

const parseOptionalInteger = (value: unknown): number | undefined => {
  const parsed = Number(value);
  if (Number.isFinite(parsed)) return parsed;

  if (typeof value !== "string") return undefined;

  const trimmed = value.trim();
  if (!trimmed) return undefined;

  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = ((hash << 5) - hash + trimmed.charCodeAt(i)) | 0;
  }

  return 900_000_000 + Math.abs(hash % 1_000_000_000);
};

const parseStatus = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeTimetableTrip = (trip: any): Trip => {
  return {
    tripId: parseOptionalInteger(trip.trip_id ?? trip.tripId) ?? 0,
    startDate: trip.start_date ?? trip.startDate,
    endDate: trip.end_date ?? trip.endDate,
    name: trip.name,
    mode: trip.mode || "FERRY",
    operatorId: trip.operator_id ?? trip.operatorId,
    serviceId: trip.service_id ?? trip.serviceId,
    vehicleId: trip.vehicle_id ?? trip.vehicleId,
    departure: trip.departure,
    departureType: trip.departure_type ?? trip.departureType,
    departureTime: trip.departure_time ?? trip.departureTime,
    arrival: trip.arrival,
    arrivalType: trip.arrival_type ?? trip.arrivalType,
    arrivalTime: trip.arrival_time ?? trip.arrivalTime,
    activeDays: trip.active_days ?? trip.activeDays,
    addedDates: trip.added_dates ?? trip.addedDates,
    removedDates: trip.removed_dates ?? trip.removedDates,
    platform: trip.platform,
    terminal: trip.terminal,
    gate: trip.gate,
    nextId: parseOptionalInteger(trip.next_id ?? trip.nextId),
    status: parseStatus(trip.status),
    price: parseOptionalInteger(trip.price),
    via: trip.via,
  };
};

export const useFerryStore = defineStore("ferry", () => {
  const logger = createLogger("ferryStore");
  // State
  const scheduledTimetableData = ref<Trip[]>([]);
  const statusExtraTrips = ref<Trip[]>([]);
  const timetableData = computed<Trip[]>({
    get: () => [
      ...scheduledTimetableData.value,
      ...statusExtraTrips.value,
    ],
    set: (trips) => {
      // 既存の公開インターフェースから時刻表を差し替える場合は、
      // その値を公式時刻表として扱い、動的な臨時便はリセットする。
      scheduledTimetableData.value = trips;
      statusExtraTrips.value = [];
    },
  });
  const hasScheduledTimetable = computed(
    () => scheduledTimetableData.value.length > 0
  );
  const shipStatus = ref<ShipStatusStoreState>({
    isokaze: null as ShipStatus | null,
    dozen: null as ShipStatus | null,
    ferry: null as FerryStatus | null,
    kunigaKankou: null as SightseeingStatus | null,
  });
  // 固定の初期日付を使用（ハイドレーションエラー対策）
  const getInitialDate = () => {
    // JSTで本日の日付（0:00）を取得（海外端末でも常にJST）
    return getTodayJstMidnight();
  };
  const selectedDate = ref(getInitialDate());
  // SSR/CSRで同じ初期値を保証
  const departure = ref<string>("");
  const arrival = ref<string>("");
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  const statusError = ref<string | null>(null);
  const lastFetchTime = ref<Date | null>(null);
  const busStops = ref<string[]>([]);
  const busStopLocations = ref<Record<string, BusStopLocation>>({});
  const busStopRouteFilters = ref<BusStopRouteFilter[]>([]);
  const locationLabels = ref<Record<string, string>>({ ...AIRPORT_LABELS });

  // Port definitions
  const hondoPorts = ["HONDO", "HONDO_SHICHIRUI", "HONDO_SAKAIMINATO"];
  const dozenPorts = ["BEPPU", "HISHIURA", "KURI"];
  const dogoPorts = ["SAIGO"];
  const airports = AIRPORTS.map(airport => airport.id);

  const allPorts = computed(() => [...hondoPorts, ...dozenPorts, ...dogoPorts]);

  const allLocations = computed(() => [...allPorts.value, ...busStops.value, ...airports]);

  const getLocationLabel = (locationId: string): string | null => {
    return locationLabels.value[locationId] ?? null;
  };

  const isStopLocation = (locationId?: string): boolean => {
    return getLocationTypeForCode(locationId) === "STOP";
  };

  // Port data
  const ports = ref<Port[]>([
    {
      PORT_ID: "HONDO_SHICHIRUI",
      PLACE_NAME_JA: "七類港",
      PLACE_NAME_EN: "Shichirui Port",
      island_ja: "本土",
      island_en: "Mainland",
    },
    {
      PORT_ID: "HONDO_SAKAIMINATO",
      PLACE_NAME_JA: "境港",
      PLACE_NAME_EN: "Sakaiminato Port",
      island_ja: "本土",
      island_en: "Mainland",
    },
    {
      PORT_ID: "SAIGO",
      PLACE_NAME_JA: "西郷港",
      PLACE_NAME_EN: "Saigo Port",
      island_ja: "隠岐の島町",
      island_en: "Okinoshima Town",
    },
    {
      PORT_ID: "BEPPU",
      PLACE_NAME_JA: "別府港",
      PLACE_NAME_EN: "Beppu Port",
      island_ja: "西ノ島",
      island_en: "Nishinoshima",
    },
    {
      PORT_ID: "HISHIURA",
      PLACE_NAME_JA: "菱浦港",
      PLACE_NAME_EN: "Hishiura Port",
      island_ja: "中ノ島",
      island_en: "Nakanoshima",
    },
    {
      PORT_ID: "KURI",
      PLACE_NAME_JA: "来居港",
      PLACE_NAME_EN: "Kuri Port",
      island_ja: "知夫里島",
      island_en: "Chiburijima",
    },
  ]);

  // Ship data
  const ships = ref<Ship[]>([
    {
      SHIP_ID: "FERRY_OKI",
      SHIP_NAME_JA: "フェリーおき",
      SHIP_NAME_EN: "Ferry Oki",
    },
    {
      SHIP_ID: "FERRY_SHIRASHIMA",
      SHIP_NAME_JA: "フェリーしらしま",
      SHIP_NAME_EN: "Ferry Shirashima",
    },
    {
      SHIP_ID: "FERRY_KUNIGA",
      SHIP_NAME_JA: "フェリーくにが",
      SHIP_NAME_EN: "Ferry Kuniga",
    },
    {
      SHIP_ID: "FERRY_DOZEN",
      SHIP_NAME_JA: "フェリーどうぜん",
      SHIP_NAME_EN: "Ferry Dozen",
    },
    {
      SHIP_ID: "ISOKAZE",
      SHIP_NAME_JA: "いそかぜ",
      SHIP_NAME_EN: "Isokaze",
    },
    {
      SHIP_ID: "RAINBOWJET",
      SHIP_NAME_JA: "レインボージェット",
      SHIP_NAME_EN: "Rainbow Jet",
    },
  ]);

  // 港周辺地図は Leaflet + OpenStreetMap に移行済み（iframe 埋め込みは廃止）

  // Getters
  const isDataStale = computed(() => {
    if (!lastFetchTime.value) return true;
    const now = new Date();
    const diffMinutes =
      (now.getTime() - lastFetchTime.value.getTime()) / (1000 * 60);
    return diffMinutes > 15; // 15分以上経過したらstale
  });

  // Alerts computed from ship status
  const alerts = computed(() => {
    const alertList: Array<{
      date: string;
      shipName: string;
      departureTime: string;
      status: number;
    }> = [];

    // status値の意味:
    // 0: 通常運航
    // 1: 一部欠航
    // 2: 全便欠航
    // 3: 時間変更
    // 4: 臨時便

    // lastShipsから欠航情報を取得
    if (
      shipStatus.value.isokaze?.lastShips &&
      shipStatus.value.isokaze.status !== 0
    ) {
      shipStatus.value.isokaze.lastShips.forEach((trip: any) => {
        alertList.push({
          date: formatDateLocal(selectedDate.value),
          shipName: "ISOKAZE",
          departureTime: trip.departure_time || trip.departureTime,
          status: shipStatus.value.isokaze?.status || 2,
        });
      });
    }

    if (
      shipStatus.value.dozen?.lastShips &&
      shipStatus.value.dozen.status !== 0
    ) {
      shipStatus.value.dozen.lastShips.forEach((trip: any) => {
        alertList.push({
          date: formatDateLocal(selectedDate.value),
          shipName: "FERRY_DOZEN",
          departureTime: trip.departure_time || trip.departureTime,
          status: shipStatus.value.dozen?.status || 2,
        });
      });
    }

    return alertList;
  });

  const filteredTimetable = computed(() => {
    if (!departure.value || !arrival.value) {
      return [];
    }

    const dateStr = formatDateLocal(selectedDate.value);
    const MAX_NEXT_CHAIN = 5;

    // 期間でフィルタリング
    const validTimetable = timetableData.value.filter((trip) => {
      const normalizeYmd = (value: string): string => {
        // データ側は YYYY/MM/DD と YYYY-MM-DD が混在するため正規化
        return value.replace(/\//g, "-").slice(0, 10);
      };
      const startYmd = normalizeYmd(trip.startDate);
      const endYmd = normalizeYmd(trip.endDate);

      // すべてJSTの暦日として比較する
      const startDate = parseYmdAsJstMidnight(startYmd);
      const endExclusive = addDaysJst(parseYmdAsJstMidnight(endYmd), 1); // 終了日の翌日0:00(JST)
      const currentDate = parseYmdAsJstMidnight(dateStr);

      return currentDate >= startDate && currentDate < endExclusive && isTripActiveOnDate(trip, selectedDate.value, dateStr);
    });

    // 出発地でフィルタリング
    const departureTimetable = validTimetable.filter((trip) => {
      return departure.value === "HONDO"
        ? trip.departure === "HONDO_SHICHIRUI" ||
            trip.departure === "HONDO_SAKAIMINATO"
        : trip.departure === departure.value;
    });

    // 本土の港を判定する関数
    const isMainlandPort = (port: string | undefined): boolean => {
      return port === "HONDO_SHICHIRUI" || port === "HONDO_SAKAIMINATO";
    };

    // 直行便を抽出（本土の港が途中経由地にある便は除外）
    const directTrips = departureTimetable.filter((trip) => {
      // 本土の港が途中経由地（出発地/目的地以外）にある便を除外
      if (trip.via && isMainlandPort(trip.via)) {
        // 出発地または目的地が本土の港の場合は除外しない
        if (!isMainlandPort(trip.departure) && !isMainlandPort(trip.arrival)) {
          return false;
        }
      }

      return arrival.value === "HONDO"
        ? trip.arrival === "HONDO_SHICHIRUI" ||
            trip.arrival === "HONDO_SAKAIMINATO"
        : trip.arrival === arrival.value;
    });

    const resultTimetable: Trip[] = [];

    // 直行便を結果に追加
    if (departure.value === "HONDO" || arrival.value === "HONDO") {
      directTrips.forEach((trip) => {
        let departureLabel = "";
        let arrivalLabel = "";

        if (trip.departure === "HONDO_SHICHIRUI") {
          departureLabel = "TIMETABLE_SUP_SHICHIRUI";
        } else if (trip.departure === "HONDO_SAKAIMINATO") {
          departureLabel = "TIMETABLE_SUP_SAKAIMINATO";
        }

        if (trip.arrival === "HONDO_SHICHIRUI") {
          arrivalLabel = "TIMETABLE_SUP_SHICHIRUI";
        } else if (trip.arrival === "HONDO_SAKAIMINATO") {
          arrivalLabel = "TIMETABLE_SUP_SAKAIMINATO";
        }

        resultTimetable.push({
          ...trip,
          departure: trip.departure,
          arrival: trip.arrival,
          departureLabel,
          arrivalLabel,
        });
      });
    } else {
      resultTimetable.push(...directTrips);
    }

    // 既に抽出済みのトリップIDを記録
    const extractedTripIds = new Set(directTrips.map((t) => t.tripId));

    // 乗り継ぎルートを探索
    const remainingTrips = departureTimetable.filter(
      (trip) => !extractedTripIds.has(trip.tripId)
    );

    remainingTrips.forEach((trip) => {
      // 本土の港が途中経由地（出発地/目的地以外）にある便を除外
      if (trip.via && isMainlandPort(trip.via)) {
        if (!isMainlandPort(trip.departure) && !isMainlandPort(trip.arrival)) {
          return;
        }
      }

      if (trip.nextId) {
        let nextId = trip.nextId;

        for (let i = 0; i < MAX_NEXT_CHAIN; i++) {
          const nextTrip = validTimetable.find((t) => t.tripId === nextId);
          if (!nextTrip) break;

          // 出発地を経由するパスは省く
          if (nextTrip.departure === trip.departure) break;

          // 本土経由ルートは省く
          if (
            (nextTrip.arrival === "HONDO_SHICHIRUI" ||
              nextTrip.arrival === "HONDO_SAKAIMINATO") &&
            (trip.departure === "HONDO_SHICHIRUI" ||
              trip.departure === "HONDO_SAKAIMINATO")
          ) {
            break;
          }

          // 本土の港が途中経由地（出発地/目的地以外）にある便を除外
          if (nextTrip.via && isMainlandPort(nextTrip.via)) {
            if (
              !isMainlandPort(nextTrip.departure) &&
              !isMainlandPort(nextTrip.arrival)
            ) {
              break;
            }
          }

          // 目的地に到達した場合
          const reachesDestination =
            arrival.value === "HONDO"
              ? nextTrip.arrival === "HONDO_SHICHIRUI" ||
                nextTrip.arrival === "HONDO_SAKAIMINATO"
              : nextTrip.arrival === arrival.value;

          if (reachesDestination) {
            let departureLabel = "";
            let arrivalLabel = "";

            if (departure.value === "HONDO") {
              if (trip.departure === "HONDO_SHICHIRUI") {
                departureLabel = "TIMETABLE_SUP_SHICHIRUI";
              } else if (trip.departure === "HONDO_SAKAIMINATO") {
                departureLabel = "TIMETABLE_SUP_SAKAIMINATO";
              }
            }

            if (arrival.value === "HONDO") {
              if (nextTrip.arrival === "HONDO_SHICHIRUI") {
                arrivalLabel = "TIMETABLE_SUP_SHICHIRUI";
              } else if (nextTrip.arrival === "HONDO_SAKAIMINATO") {
                arrivalLabel = "TIMETABLE_SUP_SAKAIMINATO";
              }
            }

            resultTimetable.push({
              ...trip,
              arrival: nextTrip.arrival,
              arrivalTime: nextTrip.arrivalTime,
              departureLabel,
              arrivalLabel,
            });
            break;
          }

          if (!nextTrip.nextId) break;
          nextId = nextTrip.nextId;
        }
      }
    });

    return resultTimetable;
  });

  const ensureBusStopsLoaded = async () => {
    if (busStops.value.length === 0) {
      try {
        const busIndex = await loadBusStopsIndex();
        busStops.value = Array.from(new Set(busIndex.stopCodes));
        locationLabels.value = {
          ...AIRPORT_LABELS,
          ...locationLabels.value,
          ...busIndex.locationLabels,
        };
        busStopLocations.value = {
          ...busStopLocations.value,
          ...busIndex.stopLocations,
        };
      } catch (busError) {
        logger.warn("Bus stop index load failed", {
          error: toLoggableError(busError),
        });
      }
    }

    if (busStopRouteFilters.value.length === 0) {
      try {
        busStopRouteFilters.value = await loadBusStopRouteFiltersIndex();
      } catch (busRouteError) {
        logger.warn("Bus stop route filter index load failed", {
          error: toLoggableError(busRouteError),
        });
      }
    }
  };

  // Actions
  const fetchTimetable = async (force = false) => {
    const nativeAtEntry = process.client && isNativeClientPlatform();
    if (!force && !isDataStale.value && hasScheduledTimetable.value) {
      return; // キャッシュが有効な場合はスキップ
    }

    isLoading.value = true;
    error.value = null;

    try {
      let data: any[] | null = null;
      let dataSource: "functions" | "storage-sdk" | "storage-public" | null = null;
      const isNativeClient = nativeAtEntry;
      const useStorageDirect = process.client && !isNativeClient;
      const config = useRuntimeConfig();
      const functionsUrl = `https://asia-northeast1-${config.public.firebase.projectId}.cloudfunctions.net/getTimetableStorage`;

      const fetchFromStorageSdk = () => {
        const { getCachedJsonFile } = useFirebaseStorage();
        return getCachedJsonFile<any[]>(TIMETABLE_STORAGE_PATH, TIMETABLE_CACHE_KEY, 15);
      };

      const fetchFromStoragePublicUrl = async () => {
        const url = buildStorageObjectDownloadUrl(
          config.public.firebase,
          TIMETABLE_STORAGE_PATH
        );

        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) {
          throw new Error(`Failed to fetch timetable from storage public URL (${response.status})`);
        }
        return (await response.json()) as any[];
      };

      const fetchFromFunctions = () => {
        return $fetch(functionsUrl) as Promise<any[]>;
      };

      if (isNativeClient) {
        // iOS/Android ネイティブアプリは最初から public URL 経由で取得
        try {
          data = await fetchFromStoragePublicUrl();
          dataSource = "storage-public";
        } catch (publicUrlError) {
          logger.warn("Native public storage URL timetable fetch failed", {
            error: toLoggableError(publicUrlError),
          });

          try {
            data = await withTimeout(
              fetchFromStorageSdk(),
              NATIVE_STORAGE_SDK_TIMEOUT_MS,
              "Storage SDK timetable fetch"
            );
            dataSource = "storage-sdk";
          } catch (storageError) {
            logger.warn("Native storage SDK fallback timetable fetch failed", {
              storagePath: TIMETABLE_STORAGE_PATH,
              error: toLoggableError(storageError),
            });
            throw storageError;
          }
        }
      } else if (useStorageDirect) {
        // Web は Firebase Storage から直接取得
        data = await fetchFromStorageSdk();
        dataSource = "storage-sdk";
      } else {
        // サーバーサイドは Firebase Functions 経由
        try {
          data = await fetchFromFunctions();
          dataSource = "functions";
        } catch (functionsError) {
          logger.warn("Functions timetable fetch failed", {
            functionsUrl,
            error: functionsError,
          });
          throw functionsError;
        }
      }

      if (!Array.isArray(data) || data.length === 0) {
        error.value = "LOAD_TIMETABLE_ERROR";
        return;
      }

      // Map API response fields to expected format
      scheduledTimetableData.value = data.map(normalizeTimetableTrip);

      lastFetchTime.value = new Date();

      // LocalStorageにキャッシュ（Webは getCachedJsonFile 側で保存済み）
      if (process.client && dataSource !== "storage-sdk") {
        try {
          localStorage.setItem(TIMETABLE_CACHE_KEY, JSON.stringify(data));
          localStorage.setItem(
            "lastFetchTime",
            lastFetchTime.value.toISOString()
          );
        } catch (e) {
          // ローカルキャッシュの書き込みが失敗しても処理を継続
        }
      }
    } catch (e) {
      if (nativeAtEntry) {
        logger.error("Native timetable fetch failed", {
          error: toLoggableError(e),
        });
      }
      error.value = "LOAD_TIMETABLE_ERROR";

      // オフラインの場合はキャッシュから読み込み
      let loadedFallbackTimetable = false;
      if (process.client) {
        try {
          const cached = localStorage.getItem(TIMETABLE_CACHE_KEY);
          if (cached) {
            const data = JSON.parse(cached) as any[];
            // Map cached data to expected format
            scheduledTimetableData.value = data.map(normalizeTimetableTrip);
            error.value = "OFFLINE_TIMETABLE_ERROR";
            loadedFallbackTimetable = true;
          }
        } catch (e) {
          // ローカルキャッシュの読み込みが失敗した場合は既存データを保持
        }
      }

      if (!loadedFallbackTimetable) {
        scheduledTimetableData.value = [];
      }
    } finally {
      isLoading.value = false;
    }
  };

  const fetchShipStatus = async () => {
    isLoading.value = true;

    try {
      const config = useRuntimeConfig();
      const [statusData, kankouData] = await Promise.all([
        $fetch(`${config.public.shipStatusApi}/status`, { timeout: SHIP_STATUS_FETCH_TIMEOUT_MS, retry: 0 }),
        $fetch(`${config.public.shipStatusApi}/status-kankou`, { timeout: SHIP_STATUS_FETCH_TIMEOUT_MS, retry: 0 }).catch(
          () => null
        ),
      ]);

      const toStatusNumber = (value: unknown): number => {
        if (typeof value === "number") {
          return value;
        }
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
      };

      if (Array.isArray(statusData)) {
        // APIレスポンスをマッピング
        const [isokazeData, dozenData, ferryData] = statusData;

        if (isokazeData) {
          const statusValue = toStatusNumber(isokazeData.status);
          shipStatus.value.isokaze = {
            ...isokazeData,
            status: statusValue,
            hasAlert: statusValue !== 0,
          };
        }

        if (dozenData) {
          const statusValue = toStatusNumber(dozenData.status);
          shipStatus.value.dozen = {
            ...dozenData,
            status: statusValue,
            hasAlert: statusValue !== 0,
          };
        }

        if (ferryData) {
          const ferryState = ferryData.ferry_state || ferryData.ferryState;
          const fastFerryState =
            ferryData.fast_ferry_state || ferryData.fastFerryState;

          // フェリーデータはスネークケースからキャメルケースに変換
          shipStatus.value.ferry = {
            ...ferryData,
            hasAlert:
              !isNormalFerryOperationState(ferryState) ||
              !isNormalFerryOperationState(fastFerryState),
            ferryState,
            ferryComment: ferryData.ferry_comment || ferryData.ferryComment,
            fastFerryState,
            fastFerryComment:
              ferryData.fast_ferry_comment || ferryData.fastFerryComment,
            todayWave: ferryData.today_wave || ferryData.todayWave,
            tomorrowWave: ferryData.tomorrow_wave || ferryData.tomorrowWave,
          };
        }
      }

      if (kankouData && Array.isArray(kankouData)) {
        const [status, courseA, courseB] = kankouData;
        if (status) {
          shipStatus.value.kunigaKankou = {
            hasAlert: true,
            success: true,
            lastUpdate: status.updated_at,
            courseA: courseA || [],
            courseB: courseB || [],
          };
        }
      }

      // 臨時便を時刻表データに追加
      processExtraShips();

      const hasStatusData = Object.values(shipStatus.value).some((status) => status !== null);
      if (typeof localStorage !== "undefined" && hasStatusData) {
        const fetchedAt = new Date();
        lastFetchTime.value = fetchedAt;
        localStorage.setItem(SHIP_STATUS_CACHE_KEY, JSON.stringify(shipStatus.value));
        localStorage.setItem(SHIP_STATUS_FETCH_TIME_KEY, fetchedAt.toISOString());
      }
      statusError.value = null;
    } catch (e) {
      statusError.value = "LOAD_STATUS_ERROR";

      if (typeof localStorage !== "undefined") {
        try {
          const cachedValue = localStorage.getItem(SHIP_STATUS_CACHE_KEY);
          if (cachedValue) {
            const cached = JSON.parse(cachedValue) as Partial<ShipStatusStoreState>;
            const hasCachedStatus = cached && typeof cached === "object" && [
              "isokaze",
              "dozen",
              "ferry",
              "kunigaKankou",
            ].some((key) => key in cached);

            if (hasCachedStatus) {
              shipStatus.value = {
                isokaze: cached.isokaze ?? null,
                dozen: cached.dozen ?? null,
                ferry: cached.ferry ?? null,
                kunigaKankou: cached.kunigaKankou ?? null,
              };

              const cachedTime = localStorage.getItem(SHIP_STATUS_FETCH_TIME_KEY);
              if (cachedTime) {
                const parsedTime = new Date(cachedTime);
                if (!Number.isNaN(parsedTime.getTime())) {
                  lastFetchTime.value = parsedTime;
                }
              }

              processExtraShips();
            }
          }
        } catch {
          // 壊れたキャッシュは無視して、運航状況なしの状態を維持する
        }
      }
    } finally {
      isLoading.value = false;
    }
  };

  const processExtraShips = () => {
    const dateStr = formatDateLocal(selectedDate.value);
    const nextExtraTrips: Trip[] = [];

    // いそかぜの臨時便
    if (shipStatus.value.isokaze?.extraShips) {
      let tripId = 1000;
      shipStatus.value.isokaze.extraShips.forEach((trip) => {
        nextExtraTrips.push({
          tripId,
          startDate: dateStr,
          endDate: dateStr,
          name: "ISOKAZE",
          departure: trip.departure,
          departureTime: trip.departure_time, // Keep as string
          arrival: trip.arrival,
          arrivalTime: trip.arrival_time || "00:00", // Keep as string
          status: 4, // Extra
          nextId: tripId + 1,
        });
        tripId++;
      });
    }

    // フェリーどうぜんの臨時便
    if (shipStatus.value.dozen?.extraShips) {
      let tripId = 2000;
      shipStatus.value.dozen.extraShips.forEach((trip) => {
        nextExtraTrips.push({
          tripId,
          startDate: dateStr,
          endDate: dateStr,
          name: "FERRY_DOZEN",
          departure: trip.departure,
          departureTime: trip.departure_time, // Keep as string
          arrival: trip.arrival,
          arrivalTime: trip.arrival_time || "00:00", // Keep as string
          status: 4, // Extra
          nextId: tripId + 1,
        });
        tripId++;
      });
    }

    // 運航状況API由来の臨時便だけを置換し、公式時刻表には触れない。
    statusExtraTrips.value = nextExtraTrips;
  };

  const setDeparture = (port: string) => {
    departure.value = port;
    // LocalStorageに保存
    if (process.client) {
      try {
        localStorage.setItem("departure", port);
      } catch (e) {}
    }
  };

  const setArrival = (port: string) => {
    arrival.value = port;
    // LocalStorageに保存
    if (process.client) {
      try {
        localStorage.setItem("arrival", port);
      } catch (e) {}
    }
  };

  const reverseRoute = () => {
    const temp = departure.value;
    departure.value = arrival.value;
    arrival.value = temp;
  };

  const setSelectedDate = (date: Date) => {
    selectedDate.value = date;
  };

  // Initialize from localStorage
  const initializeFromStorage = async () => {
    // SSR時はスキップ
    if (!process.client) return;

    // ハイドレーション完了後に実行
    await new Promise((resolve) => {
      if (document.readyState === "complete") {
        resolve(true);
      } else {
        window.addEventListener("load", () => resolve(true));
      }
    });

    // さらにnextTickで遅延
    await nextTick();

    try {
      const savedDeparture = localStorage.getItem("departure");
      const savedArrival = localStorage.getItem("arrival");

      if (savedDeparture) departure.value = savedDeparture;
      if (savedArrival) arrival.value = savedArrival;

      const savedTime = localStorage.getItem("lastFetchTime");
      if (savedTime) {
        lastFetchTime.value = new Date(savedTime);
      }

      await ensureBusStopsLoaded();
    } catch (e) {
      // ローカルストレージ読み込みに失敗した場合は既存状態を維持
    }
  };

  return {
    // State
    timetableData,
    scheduledTimetableData,
    statusExtraTrips,
    hasScheduledTimetable,
    shipStatus,
    selectedDate,
    departure,
    arrival,
    isLoading,
    error,
    statusError,
    lastFetchTime,

    // Port data
    ports,
    ships,
    hondoPorts,
    dozenPorts,
    dogoPorts,
    airports,
    allPorts,
    allLocations,
    busStops,
    busStopLocations,
    busStopRouteFilters,
    locationLabels,
    getLocationLabel,
    isStopLocation,
    // portMaps: removed (was legacy Google Maps iframe embeds)

    // Getters
    isDataStale,
    filteredTimetable,
    alerts,

    // Actions
    fetchTimetable,
    fetchShipStatus,
    ensureBusStopsLoaded,
    setDeparture,
    setArrival,
    reverseRoute,
    setSelectedDate,
    initializeFromStorage,
  };
});
