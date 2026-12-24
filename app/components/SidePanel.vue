<script setup lang="ts">
/* Beside the map: a floating column. On a phone: a low sheet that leaves most of the screen to the map, which its handle makes
   taller for reading, or smaller still. Only the handle moves it, so scrolling never does. The map keeps its size behind it.
   A page about one thing says where `back` leads: BackLink.vue and Escape both go there. */
import { useEventListener } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, provide, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { onEscape } from '~/lib/escape'
import { settle } from '~/lib/gesture'
import { lowSheet, smallest } from '~/lib/layout'
import { BACK, kept, LOWER, SCROLLER } from './panel'

const { back } = defineProps<{ wide?: boolean, back?: string }>()

const scroller = useTemplateRef<HTMLElement>('scroller')
provide(SCROLLER, scroller)
defineExpose({ scroller })

const tall = ref(false)
function lower(): boolean {
  const was = tall.value
  tall.value = false
  return was
}
provide(LOWER, lower)

/* ----- back, and the list as it was left ----- */

provide(BACK, computed(() => back))
const router = useRouter()
const { path } = useRoute()
const me = Symbol(path)
// the page before may still be there while this one arrives
kept.front = me
onEscape('panel', () => {
  if (kept.front !== me) return false
  if (lower()) return true
  if (back) router.push(back)
  return Boolean(back)
})

onMounted(() => {
  if (back) return void (kept.visited = path)
  const list = scroller.value!
  list.scrollTop = kept.scrolled.get(path) ?? 0
  const rows = [...list.querySelectorAll('a')].filter(a => a.pathname !== path && `${kept.visited}/`.startsWith(`${a.pathname}/`))
  const inView = (row: Element) => {
    const { top, bottom } = row.getBoundingClientRect()
    return bottom > 0 && top < innerHeight
  }
  const row = rows.find(inView) ?? rows[0]
  row?.focus({ preventScroll: true })
  kept.visited = ''
})
onBeforeUnmount(() => { if (!back) kept.scrolled.set(path, scroller.value!.scrollTop) })

/** The keyboard would cover a field in the low sheet. */
useEventListener(scroller, 'focusin', ({ target }) => { if ((target as Element).matches('input:not([type=checkbox]), textarea')) tall.value = true })

/* ----- dragging the handle ----- */

const sheet = useTemplateRef('sheet')
/** How far the sheet is down while a finger holds it, in pixels. */
const held = ref<number | null>(null)
/** On its way up, what scrolls gets its height at once. */
const rising = ref(false)
let grab: { y: number, at: number } | null = null
let speed = 0
let last = { y: 0, time: 0 }
let dragged = false
/** How far down it stands at each stop: tall, as it opens, at its smallest. */
function stops() {
  const { offsetHeight, parentElement } = sheet.value!
  const down = (min: boolean) => offsetHeight - lowSheet(parentElement!.clientHeight, min)
  return [0, down(false), down(true)]
}
const now = () => (tall.value ? 0 : smallest.value ? 2 : 1)
function stand(stop: number) {
  rising.value = stop < now()
  tall.value = stop === 0
  if (stop > 0) smallest.value = stop === 2
}

function start(e: PointerEvent) {
  (e.currentTarget as Element).setPointerCapture(e.pointerId)
  grab = { y: e.clientY, at: stops()[now()]! }
  last = { y: e.clientY, time: e.timeStamp }
  speed = 0
  dragged = false
}
function move(e: PointerEvent) {
  if (!grab || (!dragged && Math.abs(e.clientY - grab.y) < 5)) return
  dragged = true
  held.value = Math.min(stops()[2]!, Math.max(0, grab.at + e.clientY - grab.y))
  if (e.timeStamp > last.time) speed = (e.clientY - last.y) / (e.timeStamp - last.time)
  last = { y: e.clientY, time: e.timeStamp }
}
function release() {
  if (held.value !== null) stand(stops().indexOf(settle(held.value, speed, stops())))
  rising.value = false // it had its full height while it was held
  grab = null
  held.value = null
}
/** Also what the keyboard and screen readers use. A drag ends in a click too, which is not one. */
function toggle() {
  if (!dragged) stand(now() === 1 ? 0 : 1)
  dragged = false
}
const step = (by: 1 | -1) => stand(Math.min(2, Math.max(0, now() + by)))
</script>

<template>
  <div
    ref="sheet"
    class="sheet absolute inset-x-0 bottom-0 z-20 h-9/10 rounded-t-3xl border-t border-border bg-card shadow-[0_-8px_30px_rgb(0_0_0/0.25)] side:surface side:inset-y-4 side:left-auto side:right-[calc(1rem+env(safe-area-inset-right))] side:h-auto side:overflow-hidden side:rounded-2xl"
    :class="wide ? 'side:w-[min(50%,560px)]' : 'side:w-[min(50%,420px)]'"
    :data-tall="tall" :data-held="held !== null" :data-rising="rising" :style="held === null ? undefined : { transform: `translateY(${held}px)` }"
  >
    <button
      type="button" class="absolute inset-x-0 -top-3 grid h-11 touch-none place-items-center pt-1 outline-none side:hidden"
      aria-label="Taller panel" :aria-expanded="tall" @pointerdown="start" @pointermove="move" @pointerup="release" @pointercancel="release" @click="toggle" @keydown.up.prevent="step(-1)" @keydown.down.prevent="step(1)"
    ><span class="grip h-1 w-10 rounded-full bg-muted-foreground/60" /></button>
    <div ref="scroller" class="scroller relative mt-5 overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-width:none] side:mt-0 side:[scrollbar-width:thin]">
      <main class="min-h-full pb-[env(safe-area-inset-bottom)] side:max-lg:pt-2.5"><slot /></main>
    </div>
  </div>
</template>

<style scoped>
@reference "~/assets/css/main.css";

button:focus-visible .grip { outline: 2px solid var(--ring); outline-offset: 4px; }
.scroller {
  scroll-timeline: --panel block; /* for ShrinkHeader.vue */
  @variant side { height: 100%; }
}

/* The sheet only slides. What scrolls gets the height that shows: at once on the way up, after the slide on the way down. */
@variant stacked {
  .sheet { --showing: var(--low-sheet); transform: translateY(calc(100% - var(--low-sheet))); transition: transform 0.35s var(--ease-entrance); }
  .sheet[data-tall='true'] { --showing: 90dvh; transform: none; }
  .sheet[data-held='true'] { transition: none; }
  .scroller { height: calc(var(--low-sheet) - 1.25rem); transition: height 0s 0.35s; }
  .sheet:is([data-tall='true'], [data-held='true']) .scroller { height: calc(100% - 1.25rem); transition: none; }
  .sheet[data-rising='true'] .scroller { transition: none; }
}
</style>
