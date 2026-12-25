<script setup lang="ts">
/* A header that shrinks to one line as its panel scrolls and grows back on the way up. Its parts say what they become:
   data-shrink="mark"    stays as it is, in the line (back, a chevron)
   data-shrink="figure"  the big number, first in the line
   data-shrink="title"   beside it
   data-shrink="rest"    fades away
   The box itself never changes its height, it only slides up as far as the line: so nothing below ever jumps.
   Where the browser can, the scrolling drives it without any script; otherwise `--p` does, from 0 to 1. */
import { useEventListener, useMutationObserver, useResizeObserver } from '@vueuse/core'
import { inject, onMounted, useTemplateRef } from 'vue'
import { SCROLLER } from './panel'

defineOptions({ inheritAttrs: false })
defineProps<{ /** Only on a phone; beside the map it scrolls away. */ phone?: boolean, /** A hairline under the line. */ ruled?: boolean }>()

/** The line's height, at any text size: `top-[44px]` for what sticks under it. */
const LINE = 44
const FIGURE = 22
const TITLE = 15
const GAP = 10

const scroller = inject(SCROLLER)!
const start = useTemplateRef('start')
const box = useTemplateRef('box')
const driven = CSS.supports('animation-timeline: scroll()')
/** The scroll positions between which it shrinks. */
let from = 0
let to = 1

function place(el: HTMLElement) {
  let [x, y] = [0, 0]
  for (let at: HTMLElement | null = el; at && at !== box.value; at = at.offsetParent as HTMLElement | null) [x, y] = [x + at.offsetLeft, y + at.offsetTop]
  return { x, y: y + el.offsetHeight / 2 }
}

/** Offsets, unlike rectangles, do not see the transforms of the parts, so this can be asked at any moment. */
function measure() {
  if (!box.value || !start.value) return
  // offsetHeight is rounded: what scrolls by would show in a slit above the tabs
  const { height } = box.value.getBoundingClientRect()
  from = start.value.offsetTop
  to = from + Math.max(1, height - LINE)
  const set = (el: HTMLElement, values: Record<string, string>) => { for (const name in values) el.style.setProperty(name, values[name]!) }
  set(box.value, { '--from': `${from}px`, '--to': `${to}px`, 'top': `${Math.min(0, LINE - height)}px` })
  let next: number | null = null
  for (const kind of ['figure', 'title', 'mark'] as const) {
    for (const el of box.value.querySelectorAll<HTMLElement>(`[data-shrink='${kind}']`)) {
      const { x, y } = place(el)
      const scale = kind === 'mark' ? 1 : kind === 'figure' ? FIGURE / el.offsetHeight : Math.min(TITLE / parseFloat(getComputedStyle(el).fontSize), (LINE - 6) / el.offsetHeight)
      set(el, { '--dx': `${kind === 'title' && next !== null ? next - x : 0}px`, '--dy': `${height - LINE / 2 - y}px`, '--scale': String(Math.min(1, scale)) })
      if (kind === 'figure') next = x + el.offsetWidth * scale + GAP
    }
  }
  follow()
}

let shown = -1
function follow() {
  if (driven || !scroller.value) return
  const p = Math.min(1, Math.max(0, (scroller.value.scrollTop - from) / (to - from)))
  if (p !== shown) box.value?.style.setProperty('--p', String(shown = p))
}
if (!driven) useEventListener(scroller, 'scroll', follow, { passive: true })

onMounted(measure)
useResizeObserver([box, scroller], measure)
useMutationObserver(box, measure, { childList: true, characterData: true, subtree: true })

/** How far the panel is scrolled when the header has just become the line. */
defineExpose({ lineAt: () => to })
</script>

<template>
  <div ref="start" aria-hidden="true" />
  <div v-bind="$attrs" ref="box" class="shrinks sticky z-10 bg-card" :class="[phone && 'phone', ruled && 'ruled']"><slot /></div>
</template>

<style>
@reference "~/assets/css/main.css";

.shrinks [data-shrink], .shrinks.ruled::after { animation: 1s linear calc(var(--p, 0) * -1s) both paused; }
.shrinks :is([data-shrink='figure'], [data-shrink='title'], [data-shrink='mark']) { animation-name: shrink; transform-origin: 0 50%; }
.shrinks [data-shrink='rest'] { animation-name: shrink-away; }
.shrinks.ruled::after { content: ''; position: absolute; inset: auto 0 0; height: 1px; background: var(--border); animation-name: shrink-rule; }

@supports (animation-timeline: scroll()) {
  .shrinks [data-shrink], .shrinks.ruled::after {
    animation-duration: auto;
    animation-delay: 0s;
    animation-play-state: running;
    animation-timeline: --panel;
    animation-range: var(--from, 0px) var(--to, 1px);
  }
}
/* The finger moves it, not the clock: the site's rule for reduced motion would make it jump. */
@media (prefers-reduced-motion: reduce) {
  .shrinks [data-shrink], .shrinks.ruled::after { animation-duration: 1s !important; }
}
@variant side {
  .shrinks.phone { position: static; background: none; }
  .shrinks.phone [data-shrink], .shrinks.phone.ruled::after { animation: none; }
  .shrinks.phone.ruled::after { display: none; }
}

@keyframes shrink { to { transform: translate(var(--dx, 0), var(--dy, 0)) scale(var(--scale, 1)); } }
/* Gone as soon as it is not seen: the line would arrive under a link that still opens. */
@keyframes shrink-away { 30%, to { opacity: 0; visibility: hidden; } }
@keyframes shrink-rule { 0%, 70% { opacity: 0; } }
</style>
