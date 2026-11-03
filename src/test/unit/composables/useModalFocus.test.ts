import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { FocusTrap } from '@headlessui/vue'
import { describe, expect, it, vi } from 'vitest'
import { useModalFocus } from '@/composables/useModalFocus'

const Modal = defineComponent({
  props: { open: Boolean },
  setup(props, { expose }) {
    const { isTopModal, focusTrapFeatures, finishModalClose } = useModalFocus(() => props.open)
    expose({ finishModalClose })
    return () => h('div', { 'data-top': String(isTopModal.value), 'data-features': String(focusTrapFeatures.value) })
  }
})

describe('useModalFocus', () => {
  it('最前面のモーダルだけがフォーカスを保持し、閉じると前面に戻す', async () => {
    const first = mount(Modal, { props: { open: true } })
    const second = mount(Modal, { props: { open: false } })
    await first.vm.$nextTick()
    expect(first.attributes('data-features')).toBe(String(FocusTrap.features.All))
    expect(second.attributes('data-features')).toBe(String(FocusTrap.features.None))

    await second.setProps({ open: true })
    expect(first.attributes('data-top')).toBe('false')
    expect(second.attributes('data-features')).toBe(String(FocusTrap.features.All))

    await second.setProps({ open: false })
    expect(first.attributes('data-top')).toBe('false')
    second.vm.$.exposed?.finishModalClose()
    await first.vm.$nextTick()
    expect(first.attributes('data-features')).toBe(String(FocusTrap.features.All))
    first.unmount()
    second.unmount()
  })

  it('Tab と Shift+Tab は無効なボタンを飛ばしてモーダル内を循環する', async () => {
    const KeyboardModal = defineComponent({
      setup() {
        const { trapModalTab } = useModalFocus(true)
        return () => h('div', { tabindex: -1, onKeydown: trapModalTab }, [
          h('button', { id: 'first' }, 'first'),
          h('button', { id: 'disabled', disabled: true }, 'disabled'),
          h('button', { id: 'last' }, 'last')
        ])
      }
    })
    const wrapper = mount(KeyboardModal, { attachTo: document.body })
    await wrapper.vm.$nextTick()
    const first = wrapper.get('#first').element as HTMLButtonElement
    const last = wrapper.get('#last').element as HTMLButtonElement
    for (const element of [first, last]) vi.spyOn(element, 'getClientRects').mockReturnValue({ length: 1 } as DOMRectList)

    first.focus()
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(last)
    last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(first)
    wrapper.unmount()
  })

  it('終了アニメーションが発火しなくてもフォーカス制御を解除する', async () => {
    vi.useFakeTimers()
    const wrapper = mount(Modal, { props: { open: true } })
    try {
      await wrapper.setProps({ open: false })
      vi.advanceTimersByTime(600)
      await wrapper.vm.$nextTick()
      expect(wrapper.attributes('data-top')).toBe('false')
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })
})
