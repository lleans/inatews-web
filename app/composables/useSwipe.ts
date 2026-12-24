/* Swiping sideways between tabs, with a finger only. The content follows it, and the next tab comes when it lets go.
   Charts that a finger reads (`touch-pan-y`) keep a slow drag to themselves: there only a quick flick turns the page.
   What scrolls sideways itself, and sliders, are left alone. So are the edges of the screen, where phones go back. */

import { useEventListener } from '@vueuse/core'
import type { Ref } from 'vue'
import { direction, turn } from '~/lib/gesture'

const EDGE = 24
const QUICK = 250

/** `go` gets 1 for the next tab and -1 for the one before; `has` says whether there is one. */
export function useSwipe(target: Readonly<Ref<HTMLElement | null>>, has: (way: 1 | -1) => boolean, go: (way: 1 | -1) => unknown) {
  let from: { id: number, x: number, y: number, time: number, chart: boolean } | null = null
  let dragging = false
  let speed = 0
  let last = { x: 0, time: 0 }

  function rest(slowly: boolean) {
    const el = target.value
    from = null
    dragging = false
    if (!el) return
    el.style.transition = slowly ? 'transform 0.25s var(--ease-entrance)' : ''
    el.style.transform = ''
  }

  useEventListener(target, 'pointerdown', (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return
    if (!e.isPrimary) return rest(true)
    from = null
    if (e.clientX < EDGE || e.clientX > innerWidth - EDGE) return
    const el = e.target as Element
    if (el.closest('input')) return
    let chart = false
    for (let at: Element | null = el; at && at !== target.value; at = at.parentElement) {
      if (at.scrollWidth > at.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(at).overflowX)) return
      chart ||= at.classList.contains('touch-pan-y')
    }
    from = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, chart }
    last = { x: e.clientX, time: e.timeStamp }
    speed = 0
  }, { passive: true })

  useEventListener(target, 'pointermove', (e: PointerEvent) => {
    if (from?.id !== e.pointerId) return
    const dx = e.clientX - from.x
    if (!dragging) {
      const way = direction(dx, e.clientY - from.y)
      if (way === 'along') return void (from = null)
      if (!way) return
      dragging = true
    }
    if (e.timeStamp > last.time) speed = (e.clientX - last.x) / (e.timeStamp - last.time)
    last = { x: e.clientX, time: e.timeStamp }
    if (from.chart) return
    target.value!.style.transition = 'none'
    target.value!.style.transform = `translateX(${has(dx < 0 ? 1 : -1) ? dx : dx / 5}px)`
  }, { passive: true })

  useEventListener(target, 'pointerup', async (e: PointerEvent) => {
    if (from?.id !== e.pointerId) return
    const dx = e.clientX - from.x
    const way = dragging && !(from.chart && e.timeStamp - from.time > QUICK) ? turn(dx, e.timeStamp - last.time > 100 ? 0 : speed, target.value!.clientWidth) : 0
    if (!way || !has(way)) return rest(true)
    from = null
    dragging = false
    await go(way)
    rest(false)
  })
  useEventListener(target, 'pointercancel', () => { if (from) rest(true) })
}
