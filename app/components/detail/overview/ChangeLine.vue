<script setup lang="ts">
/* The magnitude from the first estimate to the last, as a line. */
import type { Revision } from '~/types/api'
import { computed } from 'vue'
import { formatMag, round1 } from '~/lib/format'
import { timeScale } from '~/lib/revisionChart'
import { revisionPoints, revisionSteps } from '~/lib/revisions'
import PictureLink from './PictureLink.vue'

const { revisions, time, mag } = defineProps<{ revisions: Revision[], time: string, mag: number | null }>()

const W = 200, H = 64, EDGE = 6
const points = computed(() => revisionPoints(revisions, time))
const measured = computed(() => points.value.filter(p => p.mag !== null))
const changes = computed(() => revisionSteps(points.value).filter(row => 'point' in row).length - 1) // the first one is the estimate itself
const figure = computed(() => {
  const first = measured.value[0]!.mag!
  const now = mag ?? measured.value.at(-1)!.mag!
  return round1(first) === round1(now) ? `M${formatMag(now)}` : `M${formatMag(first)} to M${formatMag(now)}`
})
/** Each estimate holds until the next one. At least 0.4 of magnitude fills the height, so small changes look small. */
const line = computed(() => {
  const values = measured.value.map(p => p.mag!)
  const [min, max] = [Math.min(...values), Math.max(...values)]
  const { x } = timeScale(measured.value.map(p => p.t), EDGE, W - EDGE)
  const y = (v: number) => H / 2 - ((v - (min + max) / 2) / Math.max(0.4, max - min)) * (H - 2 * EDGE)
  const spots = measured.value.map(p => [x(p.t), y(p.mag!)] as const)
  return { path: spots.map(([px, py], i) => (i ? `H${px}V${py}` : `M${px},${py}`)).join('') + `H${W - EDGE}`, end: [W - EDGE, spots.at(-1)![1]] as const }
})
</script>

<template>
  <PictureLink v-if="measured.length > 1 && changes > 0" to="updates" title="Updates" :figure="figure" :caption="`${changes} change${changes === 1 ? '' : 's'} by BMKG`">
    <svg :viewBox="`0 0 ${W} ${H}`" class="h-16 w-full max-w-50" fill="none" aria-hidden="true">
      <path :d="line.path" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
      <circle :cx="line.end[0]" :cy="line.end[1]" r="4" fill="currentColor" />
    </svg>
  </PictureLink>
</template>
