import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setActivePinia, createPinia } from "pinia";
import { useFerryStore } from "@/stores/ferry";
import type { Trip } from "@/types";
import { updateOkiKisen2027Timetable } from "../../../../scripts/timetable/update-oki-kisen-2027.mjs";
import {
  mockTrips,
  mockShipStatus,
  mockFerryStatus,
} from "@/test/mocks/mockData";

const { mockIsNativePlatform } = vi.hoisted(() => ({
  mockIsNativePlatform: vi.fn(() => false),
}));

const mockGetCachedJsonFile = vi.fn();

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: mockIsNativePlatform,
  },
}));

// Mock fetch
global.fetch = vi.fn();
global.$fetch = vi.fn();

// Mock nextTick
global.nextTick = vi.fn(() => Promise.resolve());

// Mock useRuntimeConfig
vi.mock("#app", () => ({
  useRuntimeConfig: () => ({
    public: {
      firebase: {
        projectId: "test-project",
        storageBucket: "test-bucket",
      },
    },
  }),
}));

// Mock Firebase composables
vi.mock("@/composables/useFirebase", () => ({
  useFirebase: () => ({
    app: {},
    auth: {},
    firestore: {},
    storage: {},
  }),
}));

vi.mock("@/composables/useFirebaseStorage", () => ({
  useFirebaseStorage: () => ({
    downloadJSON: vi.fn().mockResolvedValue(mockTrips),
    getCachedJsonFile: mockGetCachedJsonFile,
  }),
}));

describe("Ferry Store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    localStorage.clear();
    mockGetCachedJsonFile.mockReset();
    mockIsNativePlatform.mockReset();
    mockIsNativePlatform.mockReturnValue(false);
  });

  describe("Initial State", () => {
    it("should have correct initial state", () => {
      const store = useFerryStore();

      expect(store.timetableData).toEqual([]);
      expect(store.shipStatus.isokaze).toBeNull();
      expect(store.shipStatus.dozen).toBeNull();
      expect(store.shipStatus.ferry).toBeNull();
      expect(store.departure).toBe("");
      expect(store.arrival).toBe("");
      expect(store.isLoading).toBe(false);
      expect(store.error).toBeNull();
      expect(store.statusError).toBeNull();
    });

    it("should have correct port definitions", () => {
      const store = useFerryStore();

      expect(store.hondoPorts).toContain("HONDO_SHICHIRUI");
      expect(store.hondoPorts).toContain("HONDO_SAKAIMINATO");
      expect(store.dozenPorts).toContain("BEPPU");
      expect(store.dozenPorts).toContain("HISHIURA");
      expect(store.dozenPorts).toContain("KURI");
      expect(store.dogoPorts).toContain("SAIGO");
    });
  });

  describe("Actions", () => {
    it("should fetch timetable data successfully", async () => {
      const store = useFerryStore();

      const mockData = mockTrips.map((trip) => ({
        trip_id: trip.tripId.toString(),
        start_date: trip.startDate,
        end_date: trip.endDate,
        name: trip.name,
        departure: trip.departure,
        departure_time: trip.departureTime,
        arrival: trip.arrival,
        arrival_time: trip.arrivalTime,
        status: trip.status.toString(),
        next_id: trip.nextId ? trip.nextId.toString() : undefined,
      }));

      mockGetCachedJsonFile.mockResolvedValueOnce(mockData);

      await store.fetchTimetable();

      expect(store.timetableData).toHaveLength(mockTrips.length);
      expect(store.isLoading).toBe(false);
      expect(store.error).toBeNull();
      expect(mockGetCachedJsonFile).toHaveBeenCalledWith(
        "data/timetable.json",
        "rawTimetable",
        15
      );
    });

    it("should handle fetch timetable error", async () => {
      const store = useFerryStore();

      // Mock fetch error
      mockGetCachedJsonFile.mockRejectedValueOnce(new Error("Network error"));

      await store.fetchTimetable();

      expect(store.timetableData).toEqual([]);
      expect(store.isLoading).toBe(false);
      expect(store.error).toBe("LOAD_TIMETABLE_ERROR");
    });

    it("should fetch timetable via storage public URL first on native platform", async () => {
      const store = useFerryStore();
      mockIsNativePlatform.mockReturnValueOnce(true);

      const mockData = mockTrips.map((trip) => ({
        trip_id: trip.tripId.toString(),
        start_date: trip.startDate,
        end_date: trip.endDate,
        name: trip.name,
        departure: trip.departure,
        departure_time: trip.departureTime,
        arrival: trip.arrival,
        arrival_time: trip.arrivalTime,
        status: trip.status.toString(),
      }));

      (global.fetch as any).mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: {
          get: () => null,
        },
        json: () => Promise.resolve(mockData),
      });

      await store.fetchTimetable();

      expect(global.fetch).toHaveBeenCalledWith(
        "https://firebasestorage.googleapis.com/v0/b/test-bucket/o/data%2Ftimetable.json?alt=media",
        { cache: "no-store" }
      );
      expect(mockGetCachedJsonFile).not.toHaveBeenCalled();
      expect(global.$fetch).not.toHaveBeenCalled();
      expect(store.timetableData).toHaveLength(mockTrips.length);
    });

    it("should fallback to Storage SDK when native storage public URL fails", async () => {
      const store = useFerryStore();
      mockIsNativePlatform.mockReturnValueOnce(true);

      const mockData = mockTrips.map((trip) => ({
        trip_id: trip.tripId.toString(),
        start_date: trip.startDate,
        end_date: trip.endDate,
        name: trip.name,
        departure: trip.departure,
        departure_time: trip.departureTime,
        arrival: trip.arrival,
        arrival_time: trip.arrivalTime,
        status: trip.status.toString(),
      }));

      (global.fetch as any).mockRejectedValueOnce(new Error("Public URL failed"));
      mockGetCachedJsonFile.mockResolvedValueOnce(mockData);

      await store.fetchTimetable();

      expect(global.$fetch).not.toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalledWith(
        "https://firebasestorage.googleapis.com/v0/b/test-bucket/o/data%2Ftimetable.json?alt=media",
        { cache: "no-store" }
      );
      expect(mockGetCachedJsonFile).toHaveBeenCalledTimes(1);
      expect(store.timetableData).toHaveLength(mockTrips.length);
      expect(store.error).toBeNull();
    });

    it("should set load error when native public URL and Storage SDK both fail", async () => {
      const store = useFerryStore();
      mockIsNativePlatform.mockReturnValueOnce(true);

      (global.fetch as any).mockRejectedValueOnce(new Error("Public URL unavailable"));
      mockGetCachedJsonFile.mockRejectedValueOnce(new Error("Storage SDK failed"));

      await store.fetchTimetable();

      expect(global.$fetch).not.toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalledWith(
        "https://firebasestorage.googleapis.com/v0/b/test-bucket/o/data%2Ftimetable.json?alt=media",
        { cache: "no-store" }
      );
      expect(mockGetCachedJsonFile).toHaveBeenCalledTimes(1);
      expect(store.timetableData).toEqual([]);
      expect(store.error).toBe("LOAD_TIMETABLE_ERROR");
    });

    it("should fetch ship status successfully", async () => {
      const store = useFerryStore();

      // Mock successful $fetch - return array format as expected by the store
      (global.$fetch as any).mockImplementation((url: string) => {
        if (url.includes("/status-kankou")) {
          return Promise.resolve(null);
        }
        return Promise.resolve([
          { ...mockShipStatus, status: 0 },
          { ...mockShipStatus, status: 0 },
          {
            ...mockFerryStatus,
            ferry_state: "定期運航",
            ferry_comment: mockFerryStatus.ferryComment,
            fast_ferry_state: "定期運航",
            fast_ferry_comment: mockFerryStatus.fastFerryComment,
            today_wave: mockFerryStatus.todayWave,
            tomorrow_wave: mockFerryStatus.tomorrowWave,
          }, // ferry
        ]);
      });

      await store.fetchShipStatus();

      expect(store.shipStatus.isokaze).toBeTruthy();
      expect(store.shipStatus.isokaze?.hasAlert).toBe(false);
      expect(store.shipStatus.dozen).toBeTruthy();
      expect(store.shipStatus.dozen?.hasAlert).toBe(false);
      expect(store.shipStatus.ferry).toBeTruthy();
      expect(store.shipStatus.ferry?.hasAlert).toBe(false);
      const statusCacheCall = (localStorage.setItem as any).mock.calls.find(
        ([key]: [string]) => key === "shipStatusCache"
      );
      expect(JSON.parse(statusCacheCall?.[1] || "null")).toMatchObject({
        isokaze: { status: 0, hasAlert: false },
        dozen: { status: 0, hasAlert: false },
        ferry: { ferryState: "定期運航", hasAlert: false },
      });
      expect(localStorage.setItem).toHaveBeenCalledWith(
        "shipStatusFetchTime",
        expect.any(String)
      );
    });

    it("keeps status extra ships when the scheduled timetable finishes loading later", async () => {
      const store = useFerryStore();
      const statusWithExtraShip = {
        ...mockShipStatus,
        status: 0,
        extraShips: [
          {
            departure: "BEPPU",
            departure_time: "10:15",
            arrival: "HISHIURA",
            arrival_time: "10:25",
          },
        ],
      };

      (global.$fetch as any).mockImplementation((url: string) => {
        if (url.includes("/status-kankou")) return Promise.resolve(null);
        return Promise.resolve([statusWithExtraShip, null, null]);
      });

      await store.fetchShipStatus();
      expect(store.timetableData.filter((trip) => trip.status === 4)).toHaveLength(1);

      mockGetCachedJsonFile.mockResolvedValueOnce(mockTrips.map((trip) => ({
        trip_id: trip.tripId.toString(),
        start_date: trip.startDate,
        end_date: trip.endDate,
        name: trip.name,
        departure: trip.departure,
        departure_time: trip.departureTime,
        arrival: trip.arrival,
        arrival_time: trip.arrivalTime,
        status: trip.status.toString(),
      })));

      await store.fetchTimetable();

      expect(store.hasScheduledTimetable).toBe(true);
      expect(store.timetableData.filter((trip) => trip.status === 4)).toHaveLength(1);
      expect(store.timetableData).toHaveLength(mockTrips.length + 1);
    });

    it("replaces status extra ships without duplication and removes only those trips", async () => {
      const store = useFerryStore();
      const scheduledTrip: Trip = {
        tripId: 3000,
        startDate: "2026-08-09",
        endDate: "2026-08-09",
        name: "ISOKAZE",
        departure: "BEPPU",
        departureTime: "07:00",
        arrival: "HISHIURA",
        arrivalTime: "07:10",
        status: 0,
      };
      store.timetableData = [scheduledTrip];

      let extraShips = [
        {
          departure: "BEPPU",
          departure_time: "10:15",
          arrival: "HISHIURA",
          arrival_time: "10:25",
        },
      ];
      (global.$fetch as any).mockImplementation((url: string) => {
        if (url.includes("/status-kankou")) return Promise.resolve(null);
        return Promise.resolve([
          { ...mockShipStatus, status: 0, extraShips },
          null,
          null,
        ]);
      });

      await store.fetchShipStatus();
      await store.fetchShipStatus();

      expect(store.timetableData.filter((trip) => trip.tripId === 1000)).toHaveLength(1);
      expect(store.timetableData).toContainEqual(scheduledTrip);

      extraShips = [];
      await store.fetchShipStatus();

      expect(store.timetableData.find((trip) => trip.tripId === 1000)).toBeUndefined();
      expect(store.timetableData).toEqual([scheduledTrip]);
    });

    it("should restore cached ship status when the API is offline", async () => {
      const store = useFerryStore();
      const cachedAt = "2026-07-19T06:30:00.000Z";

      const cachedStatus = JSON.stringify({
        isokaze: { ...mockShipStatus, status: 0, hasAlert: false },
        dozen: { ...mockShipStatus, status: 0, hasAlert: false },
        ferry: {
          ...mockFerryStatus,
          ferryState: "定期運航",
          fastFerryState: "定期運航",
          hasAlert: false,
        },
        kunigaKankou: null,
      });
      (localStorage.getItem as any).mockImplementation((key: string) => {
        if (key === "shipStatusCache") return cachedStatus;
        if (key === "shipStatusFetchTime") return cachedAt;
        return null;
      });
      (global.$fetch as any).mockRejectedValue(new Error("offline"));

      await store.fetchShipStatus();

      expect(store.shipStatus.isokaze?.status).toBe(0);
      expect(store.shipStatus.dozen?.hasAlert).toBe(false);
      expect(store.shipStatus.ferry?.ferryState).toBe("定期運航");
      expect(store.lastFetchTime?.toISOString()).toBe(cachedAt);
      expect(store.statusError).toBe("LOAD_STATUS_ERROR");
      expect(store.error).toBeNull();
    });

    it("should ignore a corrupt ship status cache when the API is offline", async () => {
      const store = useFerryStore();
      (localStorage.getItem as any).mockImplementation((key: string) => {
        return key === "shipStatusCache" ? "{invalid-json" : null;
      });
      (global.$fetch as any).mockRejectedValue(new Error("offline"));

      await store.fetchShipStatus();

      expect(store.shipStatus.isokaze).toBeNull();
      expect(store.shipStatus.dozen).toBeNull();
      expect(store.shipStatus.ferry).toBeNull();
      expect(store.statusError).toBe("LOAD_STATUS_ERROR");
      expect(store.error).toBeNull();
    });

    it("preserves a timetable error when the ship status request also fails", async () => {
      const store = useFerryStore();
      store.error = "LOAD_TIMETABLE_ERROR";
      (global.$fetch as any).mockRejectedValue(new Error("offline"));

      await store.fetchShipStatus();

      expect(store.error).toBe("LOAD_TIMETABLE_ERROR");
      expect(store.statusError).toBe("LOAD_STATUS_ERROR");
    });

    it("clears the ship status error after a successful retry", async () => {
      const store = useFerryStore();
      (global.$fetch as any).mockRejectedValue(new Error("offline"));
      await store.fetchShipStatus();
      expect(store.statusError).toBe("LOAD_STATUS_ERROR");

      (global.$fetch as any).mockResolvedValue([]);
      await store.fetchShipStatus();

      expect(store.statusError).toBeNull();
      expect(store.error).toBeNull();
    });

    it("limits both ship status requests to ten seconds", async () => {
      const store = useFerryStore();
      (global.$fetch as any).mockResolvedValue([]);

      await store.fetchShipStatus();

      expect(global.$fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/status$/),
        { timeout: 10_000, retry: 0 },
      );
      expect(global.$fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/status-kankou$/),
        { timeout: 10_000, retry: 0 },
      );
    });

    it("should set departure and arrival", () => {
      const store = useFerryStore();

      store.setDeparture("HONDO_SHICHIRUI");
      expect(store.departure).toBe("HONDO_SHICHIRUI");

      store.setArrival("SAIGO");
      expect(store.arrival).toBe("SAIGO");
    });

    it("should reverse route", () => {
      const store = useFerryStore();

      store.setDeparture("HONDO_SHICHIRUI");
      store.setArrival("SAIGO");

      store.reverseRoute();

      expect(store.departure).toBe("SAIGO");
      expect(store.arrival).toBe("HONDO_SHICHIRUI");
    });

    it("should set selected date", () => {
      const store = useFerryStore();
      const newDate = new Date("2024-02-01");

      store.setSelectedDate(newDate);

      expect(store.selectedDate).toEqual(newDate);
    });

    it("should use cached loader for timetable data on client", async () => {
      Object.defineProperty(process, "client", {
        value: true,
        configurable: true,
      });

      const store = useFerryStore();
      const mockSetItem = vi.fn();
      (localStorage.setItem as any) = mockSetItem;

      const mockData = mockTrips.map((trip) => ({
        trip_id: trip.tripId.toString(),
        start_date: trip.startDate,
        end_date: trip.endDate,
        name: trip.name,
        departure: trip.departure,
        departure_time: trip.departureTime,
        arrival: trip.arrival,
        arrival_time: trip.arrivalTime,
        status: trip.status.toString(),
      }));

      mockGetCachedJsonFile.mockResolvedValueOnce(mockData);

      await store.fetchTimetable();

      expect(mockGetCachedJsonFile).toHaveBeenCalledWith(
        "data/timetable.json",
        "rawTimetable",
        15
      );
      expect(mockSetItem).not.toHaveBeenCalled();

      Object.defineProperty(process, "client", {
        value: undefined,
        configurable: true,
      });
    });
  });

  describe("Ship Status API mapping", () => {
    const baseFerryResponse = {
      id: 187,
      date: "2024-06-15 08:30 更新",
      ferry_state: "全便通常運航",
      ferry_comment: "気象条件により一部で遅延の可能性があります。",
      fast_ferry_state: "1便目欠航",
      fast_ferry_comment: "波浪の影響により午前便を欠航します。",
      today_wave: "1.5m（波浪・うねりあり）",
      tomorrow_wave: "1.0m（うねり弱）",
    };

    it("maps status payload according to API spec", async () => {
      const store = useFerryStore();
      store.selectedDate = new Date("2024-06-15T00:00:00+09:00");
      store.timetableData = [];

      const apiResponse = [
        {
          id: 4581,
          ship_id: 1,
          date: "2024-06-15",
          status: "2",
          prev_status: 0,
          reason: "濃霧のため視界不良",
          last_departure_port: "別府港",
          last_arrival_port: "菱浦港",
          start_time: "08:30",
          comment: "午後便以降の見通しは11時頃に再案内予定です。",
          extraShips: [
            {
              id: 921,
              departure_port_id: 1,
              arrival_port_id: 2,
              departure_time: "10:15",
              departure: "BEPPU",
              arrival: "HISHIURA",
            },
          ],
          lastShips: [
            {
              name: "ISOKAZE",
              departure: "BEPPU",
              departure_time: "06:30",
              arrival: "HISHIURA",
              arrival_time: "07:40",
              via: null,
            },
          ],
          departure: "BEPPU",
          arrival: "HISHIURA",
        },
        {
          id: 4590,
          ship_id: 2,
          date: "2024-06-15",
          status: 0,
          prev_status: 0,
          reason: null,
          start_time: null,
          comment: null,
          extraShips: [],
          lastShips: [],
          departure: null,
          arrival: null,
        },
        baseFerryResponse,
      ];

      (global.$fetch as any).mockImplementation((url: string) => {
        if (url.includes("/status-kankou")) {
          return Promise.resolve(null);
        }
        return Promise.resolve([
          apiResponse[0],
          apiResponse[1],
          { ...baseFerryResponse },
        ]);
      });

      await store.fetchShipStatus();

      const isokaze = store.shipStatus.isokaze;
      const dozen = store.shipStatus.dozen;
      const ferry = store.shipStatus.ferry;

      expect(isokaze).toBeTruthy();
      expect(isokaze?.status).toBe(2);
      expect(isokaze?.hasAlert).toBe(true);
      expect(isokaze?.departure).toBe("BEPPU");
      expect(isokaze?.arrival).toBe("HISHIURA");
      expect(isokaze?.start_time).toBe("08:30");
      expect(isokaze?.extraShips).toHaveLength(1);
      expect(isokaze?.lastShips).toHaveLength(1);

      expect(dozen).toBeTruthy();
      expect(dozen?.status).toBe(0);
      expect(dozen?.hasAlert).toBe(false);

      expect(ferry).toBeTruthy();
      expect(ferry?.ferryState).toBe("全便通常運航");
      expect(ferry?.fastFerryState).toBe("1便目欠航");
      expect(ferry?.todayWave).toBe("1.5m（波浪・うねりあり）");
      expect(ferry?.hasAlert).toBe(true);

      const extraTrip = store.timetableData.find(
        (trip) => trip.tripId === 1000
      );
      expect(extraTrip).toBeTruthy();
      expect(extraTrip?.name).toBe("ISOKAZE");
      expect(extraTrip?.status).toBe(4);
      expect(extraTrip?.departureTime).toBe("10:15");
    });

    it("keeps scheduled trips even when their IDs overlap the legacy runtime range", async () => {
      const store = useFerryStore();
      store.selectedDate = new Date("2026-07-24T00:00:00+09:00");
      store.timetableData = [
        {
          tripId: 1000,
          startDate: "2026-07-24",
          endDate: "2026-07-24",
          name: "ISOKAZE",
          departure: "BEPPU",
          departureTime: "07:00",
          arrival: "HISHIURA",
          arrivalTime: "07:10",
          status: 4,
        },
        {
          tripId: 1007,
          nextId: 1008,
          startDate: "2026-06-01",
          endDate: "2026-08-07",
          name: "RAINBOWJET",
          departure: "HISHIURA",
          departureTime: "08:14",
          arrival: "SAIGO",
          arrivalTime: "08:45",
          status: 0,
        },
        {
          tripId: 1008,
          startDate: "2026-06-01",
          endDate: "2026-08-07",
          name: "RAINBOWJET",
          departure: "SAIGO",
          departureTime: "08:54",
          arrival: "HONDO_SHICHIRUI",
          arrivalTime: "10:03",
          status: 0,
        },
      ];

      (global.$fetch as any).mockImplementation((url: string) => {
        if (url.includes("/status-kankou")) {
          return Promise.resolve(null);
        }
        return Promise.resolve([null, null, null]);
      });

      await store.fetchShipStatus();

      expect(
        store.timetableData.find(
          (trip) => trip.tripId === 1000 && trip.name === "ISOKAZE"
        )
      ).toBeDefined();
      expect(
        store.timetableData
          .filter((trip) => trip.name === "RAINBOWJET")
          .map((trip) => ({
            tripId: trip.tripId,
            nextId: trip.nextId,
            departure: trip.departure,
            arrival: trip.arrival,
          }))
      ).toEqual([
        {
          tripId: 1007,
          nextId: 1008,
          departure: "HISHIURA",
          arrival: "SAIGO",
        },
        {
          tripId: 1008,
          nextId: undefined,
          departure: "SAIGO",
          arrival: "HONDO_SHICHIRUI",
        },
      ]);
    });

    it("handles null ship states gracefully", async () => {
      const store = useFerryStore();
      store.timetableData = [];
      (global.$fetch as any).mockImplementation((url: string) => {
        if (url.includes("/status-kankou")) {
          return Promise.resolve(null);
        }
        return Promise.resolve([null, null, null]);
      });

      await store.fetchShipStatus();

      expect(store.shipStatus.isokaze).toBeNull();
      expect(store.shipStatus.dozen).toBeNull();
      expect(store.shipStatus.ferry).toBeNull();
      expect(store.timetableData.every((trip) => trip.tripId < 1000)).toBe(
        true
      );
    });

    it("treats status 5 as alert payload", async () => {
      const store = useFerryStore();
      store.timetableData = [];
      (global.$fetch as any).mockImplementation((url: string) => {
        if (url.includes("/status-kankou")) {
          return Promise.resolve(null);
        }
        return Promise.resolve([
          null,
          {
            id: 5000,
            ship_id: 2,
            date: "2024-06-16",
            status: "5",
            prev_status: 2,
            reason: "自由記述",
            start_time: null,
            comment: "自由入力のテキスト",
            extraShips: [],
            lastShips: [],
            departure: null,
            arrival: null,
          },
          { ...baseFerryResponse },
        ]);
      });

      await store.fetchShipStatus();

      expect(store.shipStatus.isokaze).toBeNull();
      expect(store.shipStatus.dozen?.status).toBe(5);
      expect(store.shipStatus.dozen?.hasAlert).toBe(true);
    });
  });

  describe("Getters", () => {
    it("令和9年の本土到着後の折返しを島前間の直行便にせず、島内の連続区間は表示する", () => {
      const store = useFerryStore();
      const readJson = (path: string) => JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8"));
      const rawTrips = readJson("timetable.json");
      const source = readJson("gtfs/raw/ferry/oki-kisen-2027.json");
      store.timetableData = updateOkiKisen2027Timetable(rawTrips, source).trips.map((trip: any) => ({
        tripId: Number(trip.trip_id), nextId: trip.next_id ? Number(trip.next_id) : undefined,
        startDate: trip.start_date, endDate: trip.end_date, name: trip.name,
        departure: trip.departure, departureTime: trip.departure_time,
        arrival: trip.arrival, arrivalTime: trip.arrival_time,
        activeDays: trip.active_days, addedDates: trip.added_dates, removedDates: trip.removed_dates,
        status: 0,
      }));

      store.setDeparture("BEPPU");
      store.setArrival("HISHIURA");
      store.setSelectedDate(new Date(2027, 7, 10));
      expect(store.filteredTimetable.some(trip => trip.name === "RAINBOWJET" &&
        trip.departureTime === "14:12" && trip.arrivalTime === "18:40")).toBe(false);
      expect(store.filteredTimetable).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: "RAINBOWJET", departureTime: "7:40", arrivalTime: "7:50" }),
      ]));
      store.setArrival("HONDO_SHICHIRUI");
      expect(store.filteredTimetable.some(trip => trip.name === "RAINBOWJET" &&
        trip.departureTime === "14:12" && trip.arrivalTime === "15:12")).toBe(true);
      store.setDeparture("HONDO_SHICHIRUI");
      store.setArrival("HISHIURA");
      expect(store.filteredTimetable.some(trip => trip.name === "RAINBOWJET" &&
        trip.departureTime === "16:50" && trip.arrivalTime === "18:40")).toBe(true);

      store.setDeparture("BEPPU");
      store.setArrival("SAIGO");
      store.setSelectedDate(new Date(2027, 0, 5));
      expect(store.filteredTimetable.some(trip => trip.name === "FERRY_SHIRASHIMA" &&
        trip.departureTime === "10:20" && trip.arrivalTime === "18:35")).toBe(false);
      expect(store.filteredTimetable.some(trip => trip.name === "FERRY_OKI" &&
        trip.departureTime === "14:00" && trip.arrivalTime === "15:10")).toBe(true);

      store.setDeparture("HISHIURA");
      store.setSelectedDate(new Date(2027, 2, 1));
      expect(store.filteredTimetable.some(trip => trip.name === "FERRY_OKI" &&
        trip.departureTime === "13:30" && trip.arrivalTime === "15:15")).toBe(true);
    });

    it("should filter timetable by selected date and ports", async () => {
      const store = useFerryStore();

      // Set up test data
      store.timetableData = mockTrips;
      store.setDeparture("HONDO_SHICHIRUI");
      store.setArrival("SAIGO");
      store.setSelectedDate(new Date("2024-01-15"));

      const filtered = store.filteredTimetable;

      expect(filtered).toHaveLength(1);
      expect(filtered[0].tripId).toBe(1);
    });

    it("should check if data is stale", () => {
      const store = useFerryStore();

      // No fetch time - should be stale
      expect(store.isDataStale).toBe(true);

      // Recent fetch - should not be stale
      store.lastFetchTime = new Date();
      expect(store.isDataStale).toBe(false);

      // Old fetch - should be stale
      const oldTime = new Date();
      oldTime.setMinutes(oldTime.getMinutes() - 20);
      store.lastFetchTime = oldTime;
      expect(store.isDataStale).toBe(true);
    });

    it("should format date in local timezone (not UTC)", () => {
      const store = useFerryStore();

      // ローカル時間で 2024-01-15 00:00:00 を設定
      // この日付は、toISOString()を使うとUTC変換で1日前になる可能性がある
      const localDate = new Date(2024, 0, 15, 0, 0, 0, 0); // 2024-01-15 00:00:00 ローカル時間
      store.setSelectedDate(localDate);

      // アラート生成で使用される日付形式を確認
      // formatDateLocal はローカル時間で日付を取得するため、常に 2024-01-15 を返すべき
      const alerts = store.alerts;

      // filteredTimetable で使用される日付形式を確認
      store.setDeparture("HONDO_SHICHIRUI");
      store.setArrival("SAIGO");
      const filtered = store.filteredTimetable;

      // 日付が正しく処理されていることを確認（エラーが発生しない）
      expect(filtered).toBeDefined();
      expect(Array.isArray(filtered)).toBe(true);

      // アラートの日付が正しく設定されていることを確認
      if (alerts.length > 0) {
        // アラートの日付は formatDateLocal を使用しているため、ローカル時間の日付が設定される
        const alertDate = alerts[0].date;
        const expectedDate = "2024-01-15";
        expect(alertDate).toBe(expectedDate);
      }
    });

    it("should not have date offset issue with alerts", () => {
      const store = useFerryStore();

      // ローカル時間で同じ日付を設定
      const date1 = new Date(2024, 0, 15, 0, 0, 0, 0); // 2024-01-15 00:00:00 ローカル時間
      const date2 = new Date(2024, 0, 15, 23, 59, 59, 999); // 2024-01-15 23:59:59 ローカル時間

      store.setSelectedDate(date1);
      store.shipStatus.isokaze = {
        ...mockShipStatus,
        status: 2,
        lastShips: [
          {
            departure: "BEPPU",
            arrival: "HISHIURA",
            departure_time: "06:30",
            arrival_time: "07:40",
          },
        ],
      };
      const alerts1 = store.alerts;

      store.setSelectedDate(date2);
      const alerts2 = store.alerts;

      // 同じ日付の異なる時刻でも、同じ日付文字列が生成されることを確認
      if (alerts1.length > 0 && alerts2.length > 0) {
        expect(alerts1[0].date).toBe(alerts2[0].date);
        expect(alerts1[0].date).toBe("2024-01-15");
      }
    });

    it("should exclude trips with mainland port as via when departure and arrival are not mainland", () => {
      const store = useFerryStore();

      // 来居発、境港経由、西郷行き（除外されるべき）
      const tripWithMainlandVia: Trip = {
        tripId: 100,
        startDate: "2024-01-01",
        endDate: "2024-12-31",
        name: "FERRY_OKI",
        departure: "KURI",
        departureTime: "08:00:00" as any,
        arrival: "SAIGO",
        arrivalTime: "10:00:00" as any,
        status: 0,
        via: "HONDO_SAKAIMINATO", // 本土の港が経由地
      };

      // 来居発、境港経由、境港行き（除外されない - 目的地が本土の港）
      const tripWithMainlandViaToMainland: Trip = {
        tripId: 101,
        startDate: "2024-01-01",
        endDate: "2024-12-31",
        name: "FERRY_OKI",
        departure: "KURI",
        departureTime: "08:00:00" as any,
        arrival: "HONDO_SAKAIMINATO",
        arrivalTime: "10:00:00" as any,
        status: 0,
        via: "HONDO_SAKAIMINATO", // 本土の港が経由地だが、目的地も本土の港
      };

      // 境港発、境港経由、西郷行き（除外されない - 出発地が本土の港）
      const tripWithMainlandViaFromMainland: Trip = {
        tripId: 102,
        startDate: "2024-01-01",
        endDate: "2024-12-31",
        name: "FERRY_OKI",
        departure: "HONDO_SAKAIMINATO",
        departureTime: "08:00:00" as any,
        arrival: "SAIGO",
        arrivalTime: "10:00:00" as any,
        status: 0,
        via: "HONDO_SAKAIMINATO", // 本土の港が経由地だが、出発地も本土の港
      };

      // 通常の便（経由地なし）
      const normalTrip: Trip = {
        tripId: 103,
        startDate: "2024-01-01",
        endDate: "2024-12-31",
        name: "FERRY_OKI",
        departure: "KURI",
        departureTime: "08:00:00" as any,
        arrival: "SAIGO",
        arrivalTime: "10:00:00" as any,
        status: 0,
      };

      store.timetableData = [
        tripWithMainlandVia,
        tripWithMainlandViaToMainland,
        tripWithMainlandViaFromMainland,
        normalTrip,
      ];

      // 来居 → 西郷の検索
      store.setDeparture("KURI");
      store.setArrival("SAIGO");
      store.setSelectedDate(new Date("2024-01-15"));

      const filtered = store.filteredTimetable;

      // 来居発、境港経由、西郷行きは除外される
      expect(filtered.find((t) => t.tripId === 100)).toBeUndefined();
      // 通常の便は含まれる
      expect(filtered.find((t) => t.tripId === 103)).toBeDefined();

      // 来居 → 境港の検索
      store.setArrival("HONDO_SAKAIMINATO");
      const filteredToMainland = store.filteredTimetable;

      // 来居発、境港経由、境港行きは除外されない（目的地が本土の港）
      expect(filteredToMainland.find((t) => t.tripId === 101)).toBeDefined();

      // 境港 → 西郷の検索
      store.setDeparture("HONDO_SAKAIMINATO");
      store.setArrival("SAIGO");
      const filteredFromMainland = store.filteredTimetable;

      // 境港発、境港経由、西郷行きは除外されない（出発地が本土の港）
      expect(filteredFromMainland.find((t) => t.tripId === 102)).toBeDefined();
    });
  });

  describe("LocalStorage Integration", () => {
    it("should initialize from localStorage", async () => {
      // Mock process.client and document
      Object.defineProperty(process, "client", {
        value: true,
        configurable: true,
      });
      Object.defineProperty(global, "document", {
        value: { readyState: "complete" },
        configurable: true,
      });

      // Mock localStorage
      (localStorage.getItem as any).mockImplementation((key: string) => {
        if (key === "departure") return "HONDO_SHICHIRUI";
        if (key === "arrival") return "SAIGO";
        if (key === "lastFetchTime") return new Date().toISOString();
        return null;
      });

      const store = useFerryStore();
      await store.initializeFromStorage();

      expect(store.departure).toBe("HONDO_SHICHIRUI");
      expect(store.arrival).toBe("SAIGO");

      // Restore mocks
      Object.defineProperty(process, "client", {
        value: undefined,
        configurable: true,
      });
    });

    it("should use cached data when force fetch is false", async () => {
      const store = useFerryStore();

      // Set up fresh cache
      const cachedData = {
        data: mockTrips,
        timestamp: new Date().toISOString(),
      };
      (localStorage.getItem as any).mockReturnValue(JSON.stringify(cachedData));
      store.lastFetchTime = new Date();
      const cachedBusTrip = {
        ...mockTrips[0],
        tripId: 3000000,
        name: "AMA_TOWN_BUS",
        mode: "BUS",
      } as Trip;
      store.busStops = [
        "BUS_AMA_100_01",
        "BUS_NISHINOSHIMA_nishinoshima_001",
        "BUS_CHIBU_kuri_naikosen",
        "BUS_OKINOSHIMA_port_mae",
      ];
      store.timetableData = [...mockTrips, cachedBusTrip];

      await store.fetchTimetable(false);

      // Should not have called fetch
      expect(global.fetch).not.toHaveBeenCalled();
      expect(store.timetableData).toEqual([...mockTrips, cachedBusTrip]);
    });
  });
});
