<script setup lang="ts">
/* Lower-hemisphere, equal-area, best double couple: the same thing BMKG's own picture shows. The full
   tensor can have a small extra part that would bend the outline away from the two planes. */
import type { NodalPlane } from '~/types/api'
import { computed } from 'vue'
import { fromPlane, planeTrace, shading, type Point } from '~/lib/fault'

const { planes } = defineProps<{ planes: [NodalPlane, NodalPlane], label: string }>()

const R = 66 // drawn at its own size, so the letters stay 12 px
const C = 75
const CY = 82 // room above for the N
const at = ([x, y]: Point) => `${(C + x * R).toFixed(2)},${(CY + y * R).toFixed(2)}`
const circle = `M${C - R},${CY}a${R},${R} 0 1,0 ${2 * R},0a${R},${R} 0 1,0 ${-2 * R},0Z`

const filled = computed(() => {
  const { curves, rim } = shading(fromPlane(planes[0]))
  return (rim ? circle : '') + curves.map(points => `M${points.map(at).join('L')}Z`).join('')
})

const drawn = computed(() => {
  const traces = planes.map(p => planeTrace(p))
  const spot = (trace: Point[], part: number) => trace[Math.round(part * (trace.length - 1))]!
  const tags = traces.map(trace => spot(trace, 0.2))
  const [first, second] = [tags[0]!, tags[1]!]
  if (Math.hypot(first[0] - second[0], first[1] - second[1]) < 0.3) tags[1] = spot(traces[1]!, 0.8)
  return traces.map((trace, i) => ({ points: trace.map(at).join(' '), x: C + tags[i]![0] * R, y: CY + tags[i]![1] * R }))
})
</script>

<template>
  <svg width="150" height="150" viewBox="0 0 150 150" role="img" :aria-label="label" class="ball max-w-full">
    <circle class="fill-background" :cx="C" :cy="CY" :r="R" />
    <path class="filled" :d="filled" fill-rule="evenodd" />
    <template v-for="(plane, i) in drawn" :key="i">
      <polyline class="fill-none stroke-background" stroke-width="4.5" :points="plane.points" />
      <polyline class="fill-none stroke-foreground" stroke-width="2" :stroke-dasharray="i ? '6 4' : undefined" :points="plane.points" />
    </template>
    <circle class="fill-none stroke-foreground" stroke-width="1.5" :cx="C" :cy="CY" :r="R" />
    <path class="stroke-foreground" stroke-width="1.5" :d="`M${C} ${CY - R}v-4`" />
    <g v-for="(plane, i) in drawn" :key="i">
      <circle class="fill-background stroke-foreground" :cx="plane.x" :cy="plane.y" r="9" />
      <text class="fill-foreground font-bold" :x="plane.x" :y="plane.y + 4" text-anchor="middle">{{ i + 1 }}</text>
    </g>
    <text class="fill-muted-foreground" :x="C" y="10" text-anchor="middle">N</text>
  </svg>
</template>

<style scoped>
.ball text { font-size: 12px; }
.filled { fill: color-mix(in oklab, var(--foreground) 45%, var(--background)); }
</style>
