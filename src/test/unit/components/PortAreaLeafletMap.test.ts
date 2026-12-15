import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import PortAreaLeafletMap from '@/components/map/PortAreaLeafletMap.client.vue'

const leaflet = vi.hoisted(() => ({ load: vi.fn() }))
vi.mock('@/utils/leafletLoader', () => ({ ensureLeafletLoaded: leaflet.load }))

describe('PortAreaLeafletMap', () => {
  it('地図の読み込み中に閉じた場合は地図を生成しない', async () => {
    let resolveLoad!: (value: unknown) => void
    leaflet.load.mockReturnValueOnce(new Promise(resolve => { resolveLoad = resolve }))
    const createMap = vi.fn()
    const wrapper = mount(PortAreaLeafletMap, {
      props: { portId: 'HONDO_SHICHIRUI' },
      global: { mocks: { $t: (key: string) => key } }
    })
    await flushPromises()
    expect(leaflet.load).toHaveBeenCalled()
    wrapper.unmount()
    resolveLoad({ map: createMap })
    await flushPromises()
    expect(createMap).not.toHaveBeenCalled()
  })
})
