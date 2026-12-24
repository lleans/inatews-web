<script setup lang="ts">
/* Peak ground acceleration against distance, drawn at the panel's real width so labels stay readable on a phone. */
import { useElementSize } from '@vueuse/core'
import { computed, ref, useTemplateRef } from 'vue'
import { chartDomain, describeReading, distanceTicks, galTicks, logPlace, type ChartPoint } from '~/lib/shakingChart'
import { mmiLabel, mmiTone } from '~/lib/shaking'

const { points } = defineProps<{ points: ChartPoint[] }>()

const H = 280
const L = 46
const R = 14
const T = 12
const B = 42
const DOT = {
  hot: { fill: 'var(--hot-solid)', ink: '#fff', edge: 'var(--background)' },
  warm: { fill: 'var(--warm-solid)', ink: '#000', edge: 'var(--background)' },
  low: { fill: 'var(--foreground)', ink: 'var(--background)', edge: 'var(--background)' },
  none: { fill: 'var(--muted)', ink: 'var(--foreground)', edge: 'var(--muted-foreground)' },
}
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

const box = useTemplateRef('box')
const svg = useTemplateRef('svg')
const { width } = useElementSize(box)

const domain = computed(() => chartDomain(points))
const x = (km: number) => logPlace(km, domain.value.x, L, width.value - R)
const y = (gal: number) => logPlace(gal, domain.value.y, H - B, T)

const dots = computed(() => points.map(({ station, km, gal }) => ({
  station, x: x(km), y: y(gal), ...DOT[mmiTone(station.mmi ?? 0)],
  label: station.mmi ? mmiLabel(station.mmi) : '?',
})))
/** Distance labels that would run into the one before are left out; their grid lines stay. */
const xTicks = computed(() => {
  let last = -Infinity
  return distanceTicks(domain.value.x).map((km) => {
    const at = x(km)
    const show = at - last >= 32
    if (show) last = at
    return { km, at, show }
  })
})

/** The station being read, by code, so a revised list keeps the reader's place. */
const picked = ref<string | null>(null)
const current = computed(() => dots.value.find(d => d.station.code === picked.value))
const tabStop = computed(() => current.value?.station.code ?? points[0]?.station.code)

/** The nearest dot within a fingertip of the pointer. */
function point(event: PointerEvent) {
  const edge = svg.value!.getBoundingClientRect()
  const [px, py] = [event.clientX - edge.left, event.clientY - edge.top]
  const [near] = dots.value
    .map(d => ({ code: d.station.code, away: Math.hypot(d.x - px, d.y - py) }))
    .sort((a, b) => a.away - b.away)
  if (near && near.away <= 22) picked.value = near.code
}

function step(event: KeyboardEvent, i: number) {
  const by = STEPS[event.key]
  if (!by) return
  event.preventDefault()
  const next = (i + by + points.length) % points.length
  svg.value!.querySelectorAll<SVGGElement>('[data-dot]')[next]?.focus()
}
</script>

<template>
  <div ref="box" class="h-70 overflow-hidden">
    <svg
      v-if="width > 0" ref="svg" :width="width" :height="H" class="block touch-pan-y text-[11px]" role="group"
      aria-label="Peak ground acceleration in gal against distance in kilometres, both on log scales"
      @pointermove="point" @pointerdown="point"
    >
      <g v-for="gal in galTicks(domain.y)" :key="gal">
        <line :x1="L" :x2="width - R" :y1="y(gal)" :y2="y(gal)" stroke="var(--border)" />
        <text :x="L - 6" :y="y(gal) + 4" text-anchor="end" class="fill-muted-foreground font-mono">{{ gal }}</text>
      </g>
      <g v-for="tick in xTicks" :key="tick.km">
        <line :x1="tick.at" :x2="tick.at" :y1="T" :y2="H - B" stroke="var(--border)" />
        <text v-if="tick.show" :x="tick.at" :y="H - B + 16" text-anchor="middle" class="fill-muted-foreground font-mono">{{ tick.km }}</text>
      </g>
      <text :x="L + (width - L - R) / 2" :y="H - 6" text-anchor="middle" class="fill-muted-foreground">Distance, km (log)</text>
      <text :transform="`translate(12 ${T + (H - T - B) / 2}) rotate(-90)`" text-anchor="middle" class="fill-muted-foreground">Peak acceleration, gal (log)</text>

      <g
        v-for="(dot, i) in dots" :key="dot.station.code" data-dot role="img" :aria-label="describeReading(dot.station)"
        :tabindex="dot.station.code === tabStop ? 0 : -1" class="group outline-none" :transform="`translate(${dot.x} ${dot.y})`"
        @focus="picked = dot.station.code" @keydown="step($event, i)"
      >
        <circle r="10" :fill="dot.fill" :stroke="dot.edge" />
        <circle r="13" fill="none" stroke="var(--ring)" stroke-width="2" class="hidden group-focus-visible:block" />
        <text y="4" text-anchor="middle" :fill="dot.ink" class="font-semibold">{{ dot.label }}</text>
      </g>
      <g v-if="current" :transform="`translate(${current.x} ${current.y})`" class="pointer-events-none" aria-hidden="true">
        <circle r="11" :fill="current.fill" stroke="var(--foreground)" stroke-width="2.5" />
        <text y="4" text-anchor="middle" :fill="current.ink" class="font-semibold">{{ current.label }}</text>
      </g>
    </svg>
  </div>
  <p class="t-caption mt-2 min-h-[2lh]" role="status">{{ current ? describeReading(current.station) : '' }}</p>
</template>
