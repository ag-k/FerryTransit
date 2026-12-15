import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { useDataPublish } from '@/composables/useDataPublish'
import { useFareStore } from '@/stores/fare'

const mocks = vi.hoisted(() => ({
  getCollection: vi.fn(),
  getDocument: vi.fn(),
  logAdminAction: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
  fetchFareData: vi.fn()
}))

vi.mock('firebase/storage', () => ({
  ref: vi.fn((_storage, path: string) => ({ path })),
  uploadBytes: mocks.uploadBytes,
  getDownloadURL: mocks.getDownloadURL
}))
vi.mock('@/composables/useAdminAuth', () => ({
  useAdminAuth: () => ({ user: ref({ uid: 'test-admin' }) })
}))
vi.mock('@/composables/useAdminFirestore', () => ({
  useAdminFirestore: () => ({
    getCollection: mocks.getCollection,
    getDocument: mocks.getDocument,
    logAdminAction: mocks.logAdminAction
  })
}))
vi.mock('@/stores/offline', () => ({
  useOfflineStore: () => ({ fetchFareData: mocks.fetchFareData })
}))

const versions = [
  { id: 'june', vesselType: 'ferry', effectiveFrom: '2026-06-01' },
  { id: 'november', vesselType: 'ferry', effectiveFrom: '2026-11-01' },
  { id: 'future', vesselType: 'ferry', effectiveFrom: '2027-04-01' }
]
const fares = [
  { versionId: 'june', adult: 3500 },
  { versionId: 'november', adult: 3870 },
  { versionId: 'future', adult: 4000 }
].map(fare => ({ ...fare, type: 'ferry', route: 'HONDO_SAIGO', departure: 'HONDO', arrival: 'SAIGO' }))

const publishFare = async () => {
  await useDataPublish().publishData('fare', true)
  const blob = mocks.uploadBytes.mock.calls.at(-1)![1] as Blob
  return JSON.parse(await blob.text())
}

describe('運賃データの公開', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-03T03:00:00Z'))
    vi.clearAllMocks()
    vi.stubGlobal('useNuxtApp', () => ({ $firebase: { storage: {} } }))
    mocks.getCollection.mockImplementation(async (name: string) => {
      if (name === 'fares') return fares
      if (name === 'fareVersions') return versions
      return []
    })
    mocks.getDocument.mockResolvedValue(null)
    mocks.uploadBytes.mockResolvedValue({ ref: {} })
    mocks.getDownloadURL.mockResolvedValue('https://example.test/fare-master.json')
    mocks.logAdminAction.mockResolvedValue(undefined)
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('過去・現在・将来の版を公開し、乗船日に応じた運賃を選べる', async () => {
    const published = await publishFare()
    expect(published.activeVersionIds.ferry).toBe('november')
    expect(published.fares[0].adult).toBe(3870)
    expect(published.versions.map((version: { id: string }) => version.id)).toEqual(['june', 'november', 'future'])

    mocks.fetchFareData.mockResolvedValue(published)
    const store = useFareStore()
    await store.loadFareMaster()
    const fareAt = (date: string) => store.getFareByRoute('HONDO', 'SAIGO', { date: new Date(date) })?.fares?.adult
    expect(fareAt('2026-10-31T14:59:59Z')).toBe(3500)
    expect(fareAt('2026-10-31T15:00:00Z')).toBe(3870)
    expect(fareAt('2027-03-31T15:00:00Z')).toBe(4000)
  })

  it('公開時の有効版を日本時間の改定日午前0時で切り替える', async () => {
    vi.setSystemTime(new Date('2026-10-31T14:59:59Z'))
    expect((await publishFare()).activeVersionIds.ferry).toBe('june')
    vi.setSystemTime(new Date('2026-10-31T15:00:00Z'))
    expect((await publishFare()).activeVersionIds.ferry).toBe('november')
  })
})
