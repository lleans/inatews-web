<script setup lang="ts">
/* When each wave reached the stations: one dot per station, two lanes, time running right.
   A filled dot was recorded, a hollow one is our estimate. The list below has the same times in words. */
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import type { StationRow } from '~/lib/arrivals'

const { rows, origin, first } = defineProps<{ rows: StationRow[], origin: number, first: string }>()
const active = defineModel<string | null>('active', { required: true })

/** The first station's dot goes over the others. */
const drawn = computed(() => [...rows].sort((a, b) => Number(a.code === first) - Number(b.code === first)))

const LANES = [{ key: 'p', label: 'First wave', y: 38 }, { key: 's', label: 'Strong wave', y: 98 }] as const
const EDGE = 8
const STEPS = [5, 10, 20, 30, 60, 120, 300, 600]

const holder = useTemplateRef('holder')
const { width } = useElementSize(holder)
const seconds = (ms: number) => (ms - origin) / 1000
const last = computed(() => Math.max(10, ...rows.map(r => seconds(r.s))))
const x = (s: number) => EDGE + (Math.max(0, s) / last.value) * (width.value - 2 * EDGE)
const ticks = computed(() => {
  const step = STEPS.find(s => last.value / s <= 5) ?? 1200
  return Array.from({ length: Math.floor(last.value / step) + 1 }, (_, i) => i * step)
    .map(s => ({ s, label: s === 0 ? 'quake' : s < 60 || step < 60 ? `+${s} s` : `+${s / 60} min` }))
})

function point(e: PointerEvent) {
  const box = holder.value!.getBoundingClientRect()
  const [px, py] = [e.clientX - box.left, e.clientY - box.top]
  const key = py < 68 ? 'p' : 's'
  const far = (r: StationRow) => Math.abs(x(seconds(r[key])) - px)
  const nearest = rows.reduce((best, r) => (far(r) < far(best) ? r : best))
  active.value = far(nearest) < 16 ? nearest.code : null
}
</script>

<template>
  <div ref="holder" class="h-[140px] touch-pan-y" role="img" :aria-label="`When the waves reached ${rows.length} stations. The list below has the times.`" @pointermove="point" @pointerdown="point" @pointerleave="active = null">
    <svg v-if="width" :width="width" height="140" class="block overflow-visible text-[13px]" aria-hidden="true">
      <g v-for="tick in ticks" :key="tick.s" class="fill-muted-foreground">
        <line :x1="x(tick.s)" :x2="x(tick.s)" y1="24" y2="112" class="stroke-border" />
        <text :x="x(tick.s)" y="134" :text-anchor="tick.s === 0 ? 'start' : x(tick.s) > width - 24 ? 'end' : 'middle'" :dx="tick.s === 0 ? -EDGE : 0">{{ tick.label }}</text>
      </g>
      <g v-for="lane in LANES" :key="lane.key">
        <text x="0" :y="lane.y - 22" class="fill-foreground stroke-card [paint-order:stroke]" stroke-width="6">{{ lane.label }}</text>
        <line :x1="EDGE" :x2="width - EDGE" :y1="lane.y" :y2="lane.y" class="stroke-border" />
        <circle
          v-for="row in drawn" :key="row.code" :cx="x(seconds(row[lane.key]))" :cy="lane.y" :r="active === row.code ? 8 : 5"
          class="dot" :class="row.code === first ? (row[`${lane.key}Seen`] ? 'fill-first stroke-card' : 'fill-card stroke-first') : row[`${lane.key}Seen`] ? 'fill-foreground stroke-card' : active === row.code ? 'fill-foreground/30 stroke-foreground' : 'fill-card stroke-foreground opacity-60'" stroke-width="1.5"
          :style="{ animationDelay: `${(seconds(row[lane.key]) / last) * 450}ms` }"
        />
      </g>
    </svg>
  </div>
</template>

<style scoped>
/* The dots light up in the order the waves reached them, within 0.7 s. */
.dot { transform-box: fill-box; transform-origin: center; transition: r 0.15s; animation: reach 0.25s var(--ease-spring) backwards; }
@keyframes reach { from { transform: scale(0); } }
</style>
