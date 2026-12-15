import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import OperationStatusModal from '@/components/common/OperationStatusModal.vue'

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
})
