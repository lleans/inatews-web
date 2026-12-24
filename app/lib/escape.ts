/* Escape goes one step back. Whoever has something to close listens for itself, at the stage where it stands:
   `over` the panel (the map's note, the alert card), then a field on its own element, `inside` the panel,
   and last the `panel` itself. An event passes them in that order, and the first to act marks it as handled. */

import { onBeforeUnmount } from 'vue'

const STAGES = {
  over: [() => document, true],
  inside: [() => document, false],
  panel: [() => window, false],
} as const

/** reka-ui closes its topmost popover by itself, but leaves no mark on the event. */
const popoverOpen = () => document.querySelector('[data-dismissable-layer]') !== null

/** `step` says whether there was anything to do. Not called while another holds the key, or text is being composed. */
export function onEscape(stage: keyof typeof STAGES, step: () => boolean) {
  const [on, capture] = STAGES[stage]
  const target: EventTarget = on()
  let popover = false
  const before = () => { popover = popoverOpen() } // it may be gone by the time the event gets here
  function key(event: Event) {
    const e = event as KeyboardEvent
    if (e.key !== 'Escape' || e.repeat || e.isComposing || e.defaultPrevented || popover) return
    if (step()) e.preventDefault()
  }
  window.addEventListener('keydown', before, true)
  target.addEventListener('keydown', key, capture)
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', before, true)
    target.removeEventListener('keydown', key, capture)
  })
}
