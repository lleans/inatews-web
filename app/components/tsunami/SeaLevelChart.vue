<script setup lang="ts">
/* A gauge's own recording, tide removed. Pointing at it, or playing it, sets the moment that the
   picture of the water, in the slot between its title and the line, shows. */
import { Pause, Play } from '@lucide/vue'
import { useDocumentVisibility, useElementSize, useRafFn } from '@vueuse/core'
import { computed, onBeforeUnmount, useTemplateRef, watch } from 'vue'
import Tip from '~/components/Tip.vue'
import { wibClock } from '~/lib/format'
import { curves, type Curve } from '~/lib/tsunami/curve'
import { levelAt, runs, type Reading } from '~/lib/tsunami/seaLevel'
import { waterFill } from '~/lib/tsunami/water'

const { readings, quakeAt } = defineProps<{ readings: Reading[], quakeAt: number, name: string, note: string | null }>()
/** The moment pointed at, or null at rest. */
const moment = defineModel<number | null>({ required: true })

const HOUR = 3600e3
const box = useTemplateRef('box')
const { width } = useElementSize(box)
const HEIGHT = 160
const FOOT = 24
/** Room for the metres, left of the drawing. */
const SIDE = 52

const from = computed(() => quakeAt - HOUR / 2)
const to = computed(() => readings.at(-1)!.at)
const seen = computed(() => readings.filter(r => r.at >= from.value))
const reach = computed(() => Math.max(0.1, ...seen.value.map(r => Math.abs(r.level))) * 1.08)
const x = (at: number) => ((at - from.value) / (to.value - from.value)) * (width.value - SIDE) + SIDE
const y = (level: number) => (HEIGHT - FOOT) * (0.5 - level / reach.value / 2)

const spot = (r: Reading) => `${x(r.at).toFixed(2)} ${y(r.level).toFixed(2)}`
const path = (all: Curve[]) => all.map(({ start, bends }) => `M${spot(start)}${bends.map(({ a, b, end }) => `C${spot(a)} ${spot(b)} ${spot(end)}`).join('')}`).join('')
const line = computed(() => {
  if (!width.value) return null
  const { solid, bridges } = curves(runs(seen.value))
  return { solid: path(solid), bridges: path(bridges) }
})
const ticks = computed(() => {
  const step = [0.05, 0.1, 0.25, 0.5, 1, 2, 5].find(s => reach.value / s < 2.4) ?? 10
  const n = Math.floor(reach.value / step)
  return Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * step)
})
const hours = computed(() => {
  const every = (to.value - from.value) / HOUR > 6 ? 2 : 1
  const first = Math.ceil((from.value / HOUR + 7) / every) * every - 7
  return Array.from({ length: 12 }, (_, i) => (first + i * every) * HOUR).filter(h => x(h) > SIDE + 14 && x(h) < width.value - 14)
})
const pointed = computed(() => (moment.value === null ? null : levelAt(seen.value, moment.value)))

/* ----- playing: four hours around the highest water in twenty seconds, so a swing stays easy to follow ----- */

const SPEED = (4 * HOUR) / 20e3
const span = computed(() => {
  const peak = seen.value.reduce((best, r) => (r.level > best.level ? r : best)).at
  const start = Math.max(quakeAt, peak - 1.5 * HOUR)
  return { start, end: Math.min(to.value, start + 4 * HOUR) }
})
const { isActive: playing, pause, resume } = useRafFn(({ delta }) => {
  const next = (moment.value ?? span.value.start) + Math.min(delta, 100) * SPEED
  moment.value = next < span.value.end ? next : null
  if (moment.value === null) pause()
}, { immediate: false })
function toggle() {
  if (playing.value) return pause()
  if (moment.value === null || moment.value >= span.value.end) moment.value = span.value.start
  resume()
}
watch(useDocumentVisibility(), now => now === 'hidden' && pause())
watch(() => readings, () => { pause(); moment.value = null })
onBeforeUnmount(pause)

function point(e: PointerEvent) {
  pause()
  const edge = box.value!.getBoundingClientRect()
  moment.value = Math.max(from.value, Math.min(to.value, from.value + ((e.clientX - edge.left - SIDE) / (edge.width - SIDE)) * (to.value - from.value)))
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse' && !playing.value) moment.value = null
}
function step(e: KeyboardEvent) {
  const move = { ArrowRight: 5, ArrowLeft: -5, PageUp: 60, PageDown: -60 }[e.key]
  if (!move) return
  e.preventDefault()
  pause()
  moment.value = Math.max(from.value, Math.min(to.value, (moment.value ?? span.value.start) + move * 60e3))
}
</script>

<template>
  <div>
    <div class="mb-5 flex items-center justify-between gap-4">
      <h2 class="t-body font-semibold">Recorded sea level <span class="t-caption block font-normal" lang="id">{{ name }}</span><span v-if="note" class="t-caption block font-normal">{{ note }}</span></h2>
      <Tip :text="playing ? 'Pause' : 'Play the recording'">
        <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform active:scale-95" @click="toggle">
          <Pause v-if="playing" class="size-4 fill-current" /><Play v-else class="size-4 translate-x-px fill-current" />
        </button>
      </Tip>
    </div>
    <slot />
    <div
      ref="box" class="cursor-crosshair touch-pan-y rounded-sm" :style="{ height: `${HEIGHT}px` }" tabindex="0" role="slider" aria-label="Sea level over time"
      :aria-valuemin="from" :aria-valuemax="to" :aria-valuenow="moment ?? span.start"
      :aria-valuetext="moment === null ? 'At rest' : `${wibClock(moment)} WIB, ${pointed === null ? 'no reading' : `${pointed.toFixed(2).replace('-0.00', '0.00')} metres`}`"
      @pointermove="point" @pointerdown="point" @pointerleave="leave" @keydown="step"
    >
      <svg v-if="width" :width="width" :height="HEIGHT" class="block overflow-visible" aria-hidden="true">
        <g v-for="t in ticks" :key="t">
          <line :x1="SIDE" :x2="width" :y1="y(t)" :y2="y(t)" stroke="currentColor" :class="t ? 'text-border' : 'text-muted-foreground/60'" />
          <text :x="SIDE - 8" :y="y(t) + 4" text-anchor="end" class="fill-muted-foreground text-[11px] tabular-nums">{{ t > 0 ? '+' : t < 0 ? '−' : '' }}{{ Number(Math.abs(t).toFixed(2)) }} m</text>
        </g>
        <line :x1="x(quakeAt)" :x2="x(quakeAt)" y1="0" :y2="HEIGHT - FOOT" stroke="currentColor" stroke-dasharray="3 3" class="text-muted-foreground" />
        <text :x="x(quakeAt)" y="-5" text-anchor="middle" class="fill-muted-foreground text-[11px]">quake</text>
        <g v-if="line" fill="none" :style="{ stroke: waterFill(1) }" stroke-width="2" stroke-linejoin="round">
          <!-- where the gauge was silent for some minutes -->
          <path :d="line.bridges" stroke-opacity="0.45" />
          <path :d="line.solid" stroke-linecap="round" />
        </g>
        <text v-for="h in hours" :key="h" :x="x(h)" :y="HEIGHT - 4" text-anchor="middle" class="fill-muted-foreground text-[11px] tabular-nums">{{ wibClock(h) }}</text>
        <g v-if="moment !== null">
          <line :x1="x(moment)" :x2="x(moment)" y1="0" :y2="HEIGHT - FOOT" stroke="currentColor" class="text-foreground/60" />
          <circle v-if="pointed !== null" :cx="x(moment)" :cy="y(pointed)" r="5" :style="{ fill: waterFill(1) }" class="stroke-card" stroke-width="2" />
        </g>
      </svg>
    </div>
  </div>
</template>
