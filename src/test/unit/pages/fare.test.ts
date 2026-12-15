import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import Fare from '@/pages/fare.vue'
import type { FareMaster } from '@/types/fare'
import japanese from '../../../../i18n/locales/ja.json'
import english from '../../../../i18n/locales/en.json'

// Mock auto-imported composables
const mockFormatCurrency = vi.fn((amount: number) => `¥${amount.toLocaleString()}`)
const mockGetAllFares = vi.fn().mockResolvedValue([
  {
    id: 'hondo-saigo',
    departure: 'HONDO',
    arrival: 'SAIGO',
    fares: {
      adult: 3520,
      child: 1760,
      seatClass: {
        class2: 3520,
        class2Special: 4000,
        class1: 4500,
        classSpecial: 5000,
        specialRoom: 6000
      },
      vehicle: {
        under3m: 8800,
        under4m: 11000,
        under5m: 13200,
        under6m: 15400,
        under7m: 17600,
        under8m: 19800,
        under9m: 22000,
        under10m: 24200,
        under11m: 26400,
        under12m: 28600,
        over12mPer1m: 2200
      }
    }
  },
  {
    id: 'saigo-hondo',
    departure: 'SAIGO',
    arrival: 'HONDO',
    fares: {
      adult: 3520,
      child: 1760,
      seatClass: {
        class2: 3520,
        class2Special: 4000,
        class1: 4500,
        classSpecial: 5000,
        specialRoom: 6000
      },
      vehicle: {
        under3m: 8800,
        under4m: 11000,
        under5m: 13200,
        under6m: 15400,
        under7m: 17600,
        under8m: 19800,
        under9m: 22000,
        under10m: 24200,
        under11m: 26400,
        under12m: 28600,
        over12mPer1m: 2200
      }
    }
  }
])

vi.stubGlobal('useFareDisplay', vi.fn(() => ({
  formatCurrency: mockFormatCurrency,
  getVehicleSizeName: vi.fn((size: string) => size),
  getAllFares: mockGetAllFares
})))

// Mock i18n
const mockT = vi.fn((key: string) => key)
const mockI18n = {
  t: mockT,
  locale: { value: 'ja' }
}


// Mock fare store
const mockFareStore = {
  isLoading: false,
  error: null,
  loadFareMaster: vi.fn().mockResolvedValue(undefined),
  getRoutesByVesselType: vi.fn(() => []),
  getActiveVersion: vi.fn(() => null),
  fareMaster: {
    innerIslandFare: {
      adult: 300,
      child: 100
    },
    innerIslandVehicleFare: {
      under5m: 1000,
      under7m: 2000,
      under10m: 3000,
      over10m: 3000
    },
    rainbowJetFares: {
      'hondo-oki': { adult: 6680, child: 3340 },
      'saigo-hondo': { adult: 6680, child: 3340 }
    },
    routes: [],
    discounts: {
      roundTrip: {
        nameKey: 'DISCOUNT_ROUND_TRIP',
        rate: 0.9,
        descriptionKey: 'DISCOUNT_ROUND_TRIP_DESC'
      },
      group: {
        nameKey: 'DISCOUNT_GROUP',
        rate: 0.85,
        minPeople: 15,
        descriptionKey: 'DISCOUNT_GROUP_DESC'
      }
    },
    notes: ['NOTE_SEASONAL_SURCHARGE']
  } as FareMaster
}

vi.stubGlobal('useFareStore', vi.fn(() => mockFareStore))

// Mock useHead and useNuxtApp
vi.stubGlobal('useHead', vi.fn())
vi.stubGlobal('useNuxtApp', vi.fn(() => ({
  $i18n: mockI18n
})))

describe('fare.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockFareStore.isLoading = false
   mockFareStore.error = null
    mockFareStore.loadFareMaster.mockResolvedValue(undefined)
    mockFareStore.getRoutesByVesselType.mockReturnValue([])
    mockFareStore.getActiveVersion.mockReturnValue(null)
    mockFormatCurrency.mockImplementation((amount: number) => `¥${amount.toLocaleString()}`)
    mockGetAllFares.mockResolvedValue([
      {
        id: 'hondo-saigo',
        departure: 'HONDO',
        arrival: 'SAIGO',
        fares: {
          adult: 3520,
          child: 1760,
          seatClass: {
            class2: 3520,
            class2Special: 4000,
            class1: 4500,
            classSpecial: 5000,
            specialRoom: 6000
          },
          vehicle: {
            under3m: 8800,
            under4m: 11000,
            under5m: 13200,
            under6m: 15400,
            under7m: 17600,
            under8m: 19800,
            under9m: 22000,
            under10m: 24200,
            under11m: 26400,
            under12m: 28600,
            over12mPer1m: 2200
          }
        }
      },
      {
        id: 'saigo-hondo',
        departure: 'SAIGO',
        arrival: 'HONDO',
        fares: {
          adult: 3520,
          child: 1760,
          seatClass: {
            class2: 3520,
            class2Special: 4000,
            class1: 4500,
            classSpecial: 5000,
            specialRoom: 6000
          },
          vehicle: {
            under3m: 8800,
            under4m: 11000,
            under5m: 13200,
            under6m: 15400,
            under7m: 17600,
            under8m: 19800,
            under9m: 22000,
            under10m: 24200,
            under11m: 26400,
            under12m: 28600,
            over12mPer1m: 2200
          }
        }
      }
    ])
  })

  it('renders fare table page', async () => {
    const wrapper = mount(Fare, {
      global: {
        mocks: {
          $t: mockT
        },
        stubs: {
          NuxtLink: true
        }
      }
    })

    expect(wrapper.find('h2').text()).toBe('FARE_TABLE')
  })

  it.each([
    [japanese, /島民往復券.*航送車両.*隠岐フリー.*休止/, /復路運賃を1割引/],
    [english, /island resident.*vehicle fare.*Oki Free.*suspended/, /10% discount on the return trip/]
  ])('休止中の割引を案内し、旧案内を表示しない', (messages, expected, obsolete) => {
    const translations = messages as unknown as Record<string, string>
    const wrapper = mount(Fare, {
      global: {
        mocks: { $t: (key: string) => translations[key] ?? key },
        stubs: { NuxtLink: true }
      }
    })

    const panel = wrapper.get('#fare-tabpanel-okiKisen')
    expect(panel.text()).toMatch(expected)
    expect(panel.text()).not.toMatch(obsolete)
    expect(panel.find('a[href="https://www.oki-kisen.co.jp/emergency/802"]').exists()).toBe(true)
  })

  it.each([
    [japanese, '※1歳未満は無料', '1歳以上小学校就学前の小児は大人1名につき1名無料', '小人は1歳以上小学校就学前'],
    [english, '* Infants under 1 year old ride free', 'Pre-school children: 1 free per adult', 'Children: ages 1 to pre-school']
  ])('内航船の幼児無料条件を示し、小人の年齢を誤って限定しない', (messages, infantFree, preschoolRule, obsolete) => {
    const translations = messages as unknown as Record<string, string>
    const wrapper = mount(Fare, {
      global: {
        mocks: { $t: (key: string) => translations[key] ?? key },
        stubs: { NuxtLink: true }
      }
    })
    const panel = wrapper.get('#fare-tabpanel-naikoSen')
    expect(panel.text()).toContain(infantFree)
    expect(panel.text()).toContain(preschoolRule)
    expect(panel.text()).not.toContain(obsolete)
    expect(panel.find('a[href="https://www.okikankou.com/fee_detail/"]').exists()).toBe(true)
  })

  it.each([
    [japanese, '小学生は小人運賃', '6歳以下の未就学児', '座席を1人で使用する場合は小人運賃', '6歳以上12歳未満'],
    [english, 'Elementary school children pay the child fare', 'preschool child aged 6 or younger', 'seat alone pays the child fare', 'Children are 6-11 years old']
  ])('隠岐汽船の小人・幼児運賃と高速船の座席条件を案内する', (messages, child, infant, seat, obsolete) => {
    const translations = messages as unknown as Record<string, string>
    const wrapper = mount(Fare, {
      global: {
        mocks: { $t: (key: string) => translations[key] ?? key },
        stubs: { NuxtLink: true }
      }
    })
    for (const id of ['okiKisen', 'rainbowJet']) {
      const panel = wrapper.get(`#fare-tabpanel-${id}`)
      expect(panel.text()).toContain(child)
      expect(panel.text()).toContain(infant)
      expect(panel.text()).not.toContain(obsolete)
    }
    expect(wrapper.get('#fare-tabpanel-rainbowJet').text()).toContain(seat)
    expect(wrapper.get('#fare-tabpanel-okiKisen').text()).not.toContain(seat)
  })

  it('shows loading state', async () => {
    mockFareStore.isLoading = true
    mockFareStore.error = null

    const wrapper = mount(Fare, {
      global: {
        mocks: {
          $t: mockT
        }
      }
    })

    expect(wrapper.find('.animate-spin').exists()).toBe(true)
    expect(wrapper.text()).toContain('LOADING')
  })

  it('shows error state', async () => {
    mockFareStore.isLoading = false
    mockFareStore.error = 'FARE_LOAD_ERROR'

    const wrapper = mount(Fare, {
      global: {
        mocks: {
          $t: mockT
        }
      }
    })

    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(wrapper.find('[role="alert"]').text()).toBe('FARE_LOAD_ERROR')
  })

  it('displays fare tables after loading', async () => {
    mockFareStore.isLoading = false
    mockFareStore.error = null

    const wrapper = mount(Fare, {
      global: {
        mocks: {
          $t: mockT
        }
      }
    })

    await wrapper.vm.$nextTick()
    await new Promise(resolve => setTimeout(resolve, 100))

    // Check passenger fare table
    expect(wrapper.text()).toContain('PASSENGER_FARE')
    expect(wrapper.text()).toContain('ADULT')
    expect(wrapper.text()).toContain('CHILD')

    // Check vehicle fare table
    expect(wrapper.text()).toContain('VEHICLE_FARE')
    expect(wrapper.text()).toContain('VEHICLE_SIZE_UNDER_3M')
    expect(wrapper.text()).toContain('VEHICLE_SIZE_UNDER_6M')
    expect(wrapper.text()).toContain('VEHICLE_SIZE_OVER_12M_PER_1M')
    expect(wrapper.get('a[href="https://www.okikankou.com/fee_detail/"]').classes()).toContain('min-h-12')
    expect(wrapper.findAll('a[href="https://www.oki-kisen.co.jp/fare/"]')
      .every(link => link.classes().includes('min-h-12'))).toBe(true)

    // Notes section is handled within individual tables; ensure stored notes remain accessible
    expect(mockFareStore.loadFareMaster).toHaveBeenCalled()
  })

  it('formats currency correctly', async () => {
    mockFareStore.isLoading = false
    mockFareStore.error = null

    const wrapper = mount(Fare, {
      global: {
        mocks: {
          $t: mockT
        }
      }
    })

    await wrapper.vm.$nextTick()
    await new Promise(resolve => setTimeout(resolve, 100))

    // Check that formatCurrency is called with representative values
    expect(mockFormatCurrency).toHaveBeenCalledWith(3520)
    expect(mockFormatCurrency).toHaveBeenCalledWith(8800)
  })

  it('船・バスタブを切り替え、町村別バス運賃を表示する', async () => {
    const wrapper = mount(Fare, {
      global: {
        mocks: {
          $t: mockT
        }
      }
    })

    const busTransportTab = wrapper.findAll('[role="tab"]')
      .find(tab => tab.text() === 'TRANSPORT_MODES.BUS')
    expect(busTransportTab).toBeDefined()
    expect(wrapper.findAll('[role="tab"]').every(tab => tab.classes().includes('min-h-12'))).toBe(true)
    await busTransportTab!.trigger('click')

    expect(busTransportTab!.attributes('aria-selected')).toBe('true')
    const busTabs = wrapper.findAll('[aria-controls="fare-tabpanel-bus"]')
    expect(busTabs).toHaveLength(8)

    const nishinoshimaTab = busTabs.find(tab => tab.text() === 'NISHINOSHIMA_TOWN_BUS')
    expect(nishinoshimaTab).toBeDefined()
    await nishinoshimaTab!.trigger('click')

    expect(nishinoshimaTab!.attributes('aria-selected')).toBe('true')
    const busPanel = wrapper.get('#fare-tabpanel-bus')
    expect(busPanel.text()).toContain('NISHINOSHIMA_TOWN_BUS')
    expect(busPanel.text()).toContain('BUS_FLAT_FARE')
    expect(busPanel.text()).toContain('¥200')

    const hatsumiTab = busTabs.find(tab => tab.text() === 'HATSUMI_BUS_CONNECTION')
    expect(hatsumiTab).toBeDefined()
    await hatsumiTab!.trigger('click')

    expect(busPanel.text()).toContain('HATSUMI_BUS_CONNECTION')
    expect(busPanel.text()).toContain('BUS_ADULT_ONE_WAY_FARE')
    expect(busPanel.text()).toContain('¥500')
  })
})
