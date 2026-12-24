<script setup lang="ts">
/* A station's past quakes: when, how strong, and in each dot how strongly it shook here. Pointing at a
   dot reads it on both axes. A click opens the quake; with a finger, the second tap. */
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import { formatMag, wibDate } from '~/lib/format'
import { EDGE, HEIGHT, historyPlot, nearestDot, type Dot } from '~/lib/historyChart'
import { placeLang, placeName } from '~/lib/places'
import { mmiLabel } from '~/lib/shaking'
import { formatKm } from '~/lib/stationList'
import type { PastShaking } from '~/lib/stationHistory'

const { past } = defineProps<{ past: PastShaking[] }>()
const emit = defineEmits<{ open: [quake: PastShaking['quake']] }>()
/** The id of the quake pointed at, here or in the list. */
const active = defineModel<string | null>('active', { required: true })

const holder = useTemplateRef('holder')
const { width } = useElementSize(holder)
const plot = computed(() => (width.value ? historyPlot(past, width.value) : null))
const dot = computed(() => plot.value?.dots.find(d => d.past.quake.id === active.value) ?? null)
/** For the keyboard and for the order in which they appear. */
const byDate = computed(() => [...plot.value?.dots ?? []].sort((a, b) => a.x - b.x))

const at = (e: MouseEvent) => {
  const box = holder.value!.getBoundingClientRect()
  return nearestDot(plot.value?.dots ?? [], e.clientX - box.left, e.clientY - box.top)
}
const point = (e: PointerEvent) => { active.value = at(e)?.past.quake.id ?? null }
let before: string | null = null
function press(e: PointerEvent) {
  before = active.value
  point(e)
}
function click(e: MouseEvent) {
  const hit = at(e)
  if (hit && hit.past.quake.id === before) emit('open', hit.past.quake)
}

const facts = ({ past: { quake, km }, mmi }: Dot) => [wibDate(quake.time), `M${formatMag(quake.mag)}`, `MMI ${mmiLabel(mmi)} here`, km !== null && formatKm(km)].filter(Boolean) as string[]
/** To the left of the dot where there is room, on the side of its line with more of it. */
const NOTE = 208
const note = computed(() => {
  if (!dot.value) return null
  const { x, y, r } = dot.value
  return { left: `${x - r - NOTE >= 0 ? x - r - NOTE : x + r}px`, ...(y > HEIGHT / 2 ? { bottom: `${HEIGHT - y + 8}px` } : { top: `${y + 8}px` }) }
})
const half = 42 // of the date on the axis
</script>

<template>
  <div
    ref="holder" class="relative touch-pan-y" :class="dot?.past.quake.open && 'cursor-pointer'" :style="{ height: `${HEIGHT}px` }" role="group"
    aria-label="Past quakes by date and magnitude. The number in a dot is the shaking here."
    @pointermove="point" @pointerdown="press" @pointerleave="e => { if (e.pointerType === 'mouse') active = null }" @click="click"
  >
    <template v-if="plot">
      <svg :width="width" :height="HEIGHT" class="block overflow-visible text-[12px] tabular-nums" aria-hidden="true">
        <text x="0" y="9" class="fill-muted-foreground">Magnitude</text>
        <g v-for="{ value, y } in plot.magnitudes" :key="value" class="fill-muted-foreground">
          <line :x1="EDGE.left" :x2="width" :y1="y" :y2="y" class="stroke-border" />
          <text x="0" :y="y + 4" :class="dot && Math.abs(dot.y - y) < 14 && 'opacity-0'">{{ value }}</text>
        </g>
        <text v-for="{ time, x, label } in plot.dates" :key="time" :x="x" :y="HEIGHT - 4" text-anchor="middle" class="fill-muted-foreground transition-opacity" :class="dot && Math.abs(dot.x - x) < 2 * half && 'opacity-0'">{{ label }}</text>

        <g v-if="dot" class="stroke-foreground">
          <line :x1="EDGE.left" :x2="dot.x - dot.r" :y1="dot.y" :y2="dot.y" />
          <line :x1="dot.x" :x2="dot.x" :y1="dot.y + dot.r" :y2="HEIGHT - EDGE.bottom + 6" />
        </g>
        <g v-for="d in plot.dots" :key="d.past.quake.id" :transform="`translate(${d.x} ${d.y})`">
          <g class="dot" :style="{ '--shade': `${d.shade * 100}%`, 'animationDelay': `${byDate.indexOf(d) * 45}ms` }" :data-on="d === dot">
            <circle :r="d.r" />
            <text y="4" text-anchor="middle" class="font-semibold" :class="d.strong ? 'fill-card' : 'fill-foreground'">{{ mmiLabel(d.mmi) }}</text>
          </g>
        </g>
        <g v-if="dot" class="font-semibold">
          <rect x="-4" :y="dot.y - 10" width="30" height="20" rx="6" class="fill-foreground" />
          <text x="11" :y="dot.y + 4" text-anchor="middle" class="fill-card">{{ formatMag(dot.past.quake.mag) }}</text>
          <g :transform="`translate(${Math.min(width - half, Math.max(half, dot.x))} ${HEIGHT - 8})`">
            <rect :x="-half" y="-11" :width="2 * half" height="20" rx="6" class="fill-foreground" />
            <text y="3.5" text-anchor="middle" class="fill-card">{{ wibDate(dot.past.quake.time) }}</text>
          </g>
        </g>
      </svg>

      <button
        v-for="d in byDate" :key="d.past.quake.id" type="button" class="pointer-events-none absolute -translate-1/2 rounded-full"
        :style="{ left: `${d.x}px`, top: `${d.y}px`, width: `${2 * d.r}px`, height: `${2 * d.r}px` }" :aria-label="[placeName(d.past.quake.place), ...facts(d)].join(', ')"
        @focus="active = d.past.quake.id" @blur="active = null" @click.stop="$emit('open', d.past.quake)"
      />

      <div v-if="dot && note" class="t-caption pointer-events-none absolute z-1 rounded-xl border border-border bg-popover px-3 py-2 shadow-xl" :style="{ ...note, width: `${NOTE}px` }" aria-hidden="true">
        <p class="font-semibold text-foreground" :lang="placeLang(dot.past.quake)">{{ placeName(dot.past.quake.place) }}</p>
        <p>{{ facts(dot).slice(0, 2).join(' · ') }}</p>
        <p>{{ facts(dot).slice(2).join(' · ') }}</p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.dot { transition: transform 0.15s; animation: arrive 0.3s var(--ease-spring) backwards; }
.dot circle { fill: color-mix(in oklab, var(--foreground) var(--shade), var(--card)); stroke: color-mix(in oklab, var(--foreground) 55%, var(--card)); }
.dot[data-on='true'] circle { stroke: var(--foreground); stroke-width: 2.5; }
@keyframes arrive { from { transform: scale(0); } }
</style>
