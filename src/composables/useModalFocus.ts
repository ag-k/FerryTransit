import { computed, onMounted, onUnmounted, reactive, watch, type MaybeRefOrGetter, toValue } from 'vue'
import { FocusTrap } from '@headlessui/vue'

// 複数のダイアログが重なったときは、最前面だけがフォーカスを保持する。
const openModals = reactive<symbol[]>([])

export function useModalFocus(visible: MaybeRefOrGetter<boolean>) {
  const id = Symbol('modal')
  let mounted = false
  let returnFocus: HTMLElement | null = null
  let closeTimer: ReturnType<typeof setTimeout> | undefined

  const remove = () => {
    const index = openModals.indexOf(id)
    if (index !== -1) openModals.splice(index, 1)
  }
  const sync = (open: boolean) => {
    if (!mounted) return
    if (closeTimer) clearTimeout(closeTimer)
    closeTimer = undefined
    if (open) {
      if (!returnFocus) returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      remove()
      openModals.push(id)
    } else if (openModals.includes(id)) {
      // 同一フレームで開閉され、leave が発火しない場合にも解除する。
      closeTimer = setTimeout(finishModalClose, 600)
    }
  }
  const finishModalClose = () => {
    if (toValue(visible)) return
    if (closeTimer) clearTimeout(closeTimer)
    closeTimer = undefined
    remove()
    if (returnFocus) {
      const target = returnFocus
      returnFocus = null
      if (target.isConnected) target.focus()
    }
  }

  watch(() => toValue(visible), sync, { flush: 'sync' })
  onMounted(() => {
    mounted = true
    sync(toValue(visible))
  })
  onUnmounted(() => {
    if (closeTimer) clearTimeout(closeTimer)
    remove()
    if (returnFocus?.isConnected) returnFocus.focus()
    returnFocus = null
  })

  const isTopModal = computed(() => openModals[openModals.length - 1] === id)
  const focusTrapFeatures = computed(() => isTopModal.value ? FocusTrap.features.All : FocusTrap.features.None)
  const trapModalTab = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey || !isTopModal.value || event.defaultPrevented) return
    const container = event.currentTarget
    if (!(container instanceof HTMLElement)) return
    const selector = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex], [contenteditable="true"]'
    const focusable = Array.from(container.querySelectorAll<HTMLElement>(selector))
      .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') &&
        !element.closest('[inert], [aria-hidden="true"]') &&
        element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden')
      .sort((a, b) => (a.tabIndex || Infinity) - (b.tabIndex || Infinity))
    event.preventDefault()
    if (focusable.length === 0) {
      container.focus()
      return
    }
    const current = focusable.findIndex(element => element === document.activeElement || element.contains(document.activeElement))
    const next = current < 0
      ? (event.shiftKey ? focusable.length - 1 : 0)
      : (current + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length
    focusable[next]?.focus()
  }
  return { isTopModal, focusTrapFeatures, finishModalClose, trapModalTab }
}
