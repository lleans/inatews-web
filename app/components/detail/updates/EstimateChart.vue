<script setup lang="ts">
/* One series on a time axis. Pointing, tapping or the arrow keys read a revision. */
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import { formatMag } from '~/lib/format'
import { CHART, chartLayout, nearest, type Series } from '~/lib/revisionChart'
import type { RevisionPoint } from '~/lib/revisions'
import ChartMark from './ChartMark.vue'
import { readout } from './words'

const { points, series, published, active } = defineProps<{ points: RevisionPoint[], series: Series, published: number, active: number | null }>()
const emit = defineEmits<{ point: [i: number], leave: [] }>()

const holder = useTemplateRef('holder')
const { width } = useElementSize(holder)
const layout = computed(() => (width.value > 100 ? chartLayout(points, series, published, Math.floor(width.value)) : null))
const mark = computed(() => layout.value?.marks.find(m => m.i === active) ?? null)
const reading = computed(() => (active === null ? '' : readout(points[active]!, series)))

function pointer(e: PointerEvent) {
  if (!layout.value?.marks.length) return
  const { marks } = layout.value
  emit('point', marks[nearest(marks.map(m => m.x), e.clientX - holder.value!.getBoundingClientRect().left)]!.i)
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse') emit('leave')
}
function key(e: KeyboardEvent) {
  const last = points.length - 1
  const at = active ?? last
  const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[e.key]
  if (to === undefined) return
  e.preventDefault()
  emit('point', Math.max(0, Math.min(last, to)))
}
</script>

<template>
  <div
    ref="holder" class="relative cursor-crosshair touch-pan-y select-none rounded-sm" :style="{ height: `${CHART.total}px` }"
    tabindex="0" role="group" aria-label="Estimates over time. Left and right arrow keys read them one by one; the full log below has the same figures."
    @pointermove="pointer" @pointerdown="pointer" @pointerleave="leave" @blur="emit('leave')" @keydown="key"
  >
    <svg v-if="layout" :key="series" :width="Math.floor(width)" :height="CHART.total" class="block overflow-visible text-[13px] tabular-nums" aria-hidden="true">
      <g class="fill-muted-foreground">
        <g v-for="tick in layout.yTicks" :key="tick.label">
          <line :x1="CHART.left" :x2="width - CHART.right" :y1="tick.y" :y2="tick.y" class="stroke-border" />
          <text :x="CHART.left - 8" :y="tick.y + 4" text-anchor="end">{{ tick.label }}</text>
        </g>
        <text v-for="tick in layout.xTicks" :key="tick.label" :x="tick.labelX" :y="CHART.tickY" text-anchor="middle">{{ tick.label }}</text>
      </g>
      <line v-if="layout.publishedY !== null" :x1="CHART.left" :x2="width - CHART.right" :y1="layout.publishedY" :y2="layout.publishedY" class="stroke-foreground/60" stroke-dasharray="1 5" stroke-width="2" stroke-linecap="round" />
      <line v-if="mark" :x1="mark.x" :x2="mark.x" :y1="CHART.top" :y2="CHART.top + CHART.height" class="stroke-foreground/40" />

      <g class="draw-in">
        <g class="fill-none stroke-muted-foreground" stroke-width="1.5">
          <path :d="layout.solid" />
          <path :d="layout.dashed" stroke-dasharray="3 3" />
        </g>
        <ChartMark v-for="m in layout.marks" :key="m.i" :x="m.x" :y="m.y" :manual="m.manual" :r="m.i === active ? 6 : 4" />
        <text v-for="type in layout.types" :key="`${type.x}-${type.y}`" :x="type.x" :y="type.y" class="fill-foreground stroke-card [paint-order:stroke]" stroke-width="4">{{ type.text }}</text>
      </g>
    </svg>
    <span
      v-if="mark" class="surface t-body pointer-events-none absolute whitespace-nowrap rounded-full px-3 py-1 tabular-nums"
      :style="{ top: `${Math.max(0, mark.y - 48)}px`, left: `${mark.x}px`, transform: `translateX(-${(mark.x / width) * 100}%)` }" aria-hidden="true"
    >{{ reading }}</span>
    <p class="sr-only" aria-live="polite">{{ reading }}</p>
    <p v-if="layout?.publishedY != null" class="sr-only">BMKG’s published magnitude is {{ formatMag(published) }}.</p>
  </div>
</template>

<style scoped>
/* Line and marks appear together, once, in step with the track on the map. */
.draw-in { animation: draw-in 0.7s cubic-bezier(0.33, 1, 0.68, 1); }
@keyframes draw-in {
  from { clip-path: inset(-20px 100% -20px -10px); }
  to { clip-path: inset(-20px -20px -20px -10px); }
}
</style>
