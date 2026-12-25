import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import OperationStatusModal from '@/components/common/OperationStatusModal.vue'
import { useFerryStore } from '@/stores/ferry'

describe('OperationStatusModal', () => {
  it('名前付きのモーダルとして表示し、閉じる操作を通知する', async () => {
    setActivePinia(createPinia())
    const wrapper = mount(OperationStatusModal, {
      props: { visible: true, shipName: 'FERRY_OKI' },
      global: { mocks: { $t: (key: string) => key }, stubs: { Teleport: true } }
    })
    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.attributes('aria-modal')).toBe('true')
    expect(dialog.attributes('aria-label')).toBe('OPERATION_STATUS')
    await dialog.get('button[aria-label="CLOSE"]').trigger('click')
    expect(wrapper.emitted('update:visible')).toEqual([[false]])
    wrapper.unmount()
  })

  it.each([
    ['休航', 'border-app-border', 'text-slate-700'],
    ['Suspended', 'border-app-border', 'text-slate-700'],
    ['欠航', 'from-red-600', 'text-red-700']
  ])('レインボージェットの状態に応じて詳細の色を表示する (%s)', (state, headerClass, badgeClass) => {
    setActivePinia(createPinia())
    const store = useFerryStore()
    store.shipStatus.ferry = { hasAlert: true, date: null, fastFerryState: state }
    const wrapper = mount(OperationStatusModal, {
      props: { visible: true, shipName: 'RAINBOWJET' },
      global: { mocks: { $t: (key: string) => key }, stubs: { Teleport: true } }
    })

    const dialog = wrapper.get('[role="dialog"]')
    const header = dialog.get('h3').element.parentElement?.parentElement
    expect(header?.classList.contains(headerClass)).toBe(true)
    const badge = dialog.findAll('span').find(span => span.text() === state)
    expect(badge?.classes()).toContain(badgeClass)
    wrapper.unmount()
  })
})
