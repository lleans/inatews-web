<script setup lang="ts">
/* How high the sea stood, to scale beside a person of 1.6 m. The line at 0 is where it would have been
   without the tsunami. It only moves when a real recording is played. */
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import { waterFill } from '~/lib/tsunami/water'

const { level, lowest = 0, highest } = defineProps<{
  /** Metres above, or below, the usual sea level. */
  level: number
  /** What the picture must have room for. */
  lowest?: number
  highest: number
}>()

const box = useTemplateRef('box')
const { width, height } = useElementSize(box)
/** A person of 1.6 m, in metres, feet at 0. */
const FIGURE = 'M0 1.6A.105 .115 0 0 1 0 1.37A.105 .115 0 0 1 0 1.6Z M-.13 1.34H.13Q.215 1.34 .225 1.25L.25 .72Q.25 .67 .213 .67Q.18 .67 .176 .72L.15 1.1L.135 .72L.13 .04Q.13 0 .078 0Q.026 0 .026 .04L.01 .66H-.01L-.026 .04Q-.026 0 -.078 0Q-.13 0 -.13 .04L-.135 .72L-.15 1.1L-.176 .72Q-.18 .67 -.213 .67Q-.25 .67 -.25 .72L-.225 1.25Q-.215 1.34 -.13 1.34Z'
const bottom = computed(() => Math.min(-0.3, lowest - 0.15))
/** Leaves the upper third free of water, for the figure. */
const top = computed(() => Math.max(1.9, highest + 0.8 * (highest - bottom.value)))
const metre = computed(() => height.value / (top.value - bottom.value))
const y = (metres: number) => (top.value - metres) * metre.value
const ticks = computed(() => {
  const step = top.value > 4 ? 2 : top.value > 2.5 ? 1 : 0.5
  return Array.from({ length: Math.floor(top.value / step) }, (_, i) => (i + 1) * step)
})
/** Only the names that fit: clear of the rounded corner and of the water's edge. */
const named = computed(() => ticks.value.filter(t => y(t) > 34 && Math.abs(y(t) - 9 - y(level)) > 10))
/** Where the person stands: clear of the figure on the left, more so on a phone. */
const at = computed(() => width.value * (width.value < 420 ? 0.74 : 0.62))
</script>

<template>
  <div ref="box" class="h-44 lg:h-60" role="img" :aria-label="`The sea ${Math.abs(level).toFixed(2)} metres ${level < 0 ? 'below' : 'above'} its usual level, beside a person of 1.6 metres`">
    <svg v-if="width" :width="width" :height="height" class="block overflow-hidden rounded-2xl bg-muted/60" aria-hidden="true">
      <g class="text-border"><line v-for="t in ticks" :key="t" x1="0" :x2="width" :y1="y(t)" :y2="y(t)" stroke="currentColor" /></g>
      <g :transform="`translate(${at} ${y(0)}) scale(${metre} ${-metre})`" class="fill-foreground/75">
        <path :d="FIGURE" />
      </g>
      <g class="water" :style="{ transform: `translateY(${y(level)}px)` }">
        <rect :width="width" :height="height * 2" :style="{ fill: waterFill(1) }" fill-opacity="0.42" />
        <rect :width="width" height="2.5" :style="{ fill: waterFill(1) }" />
      </g>
      <line x1="0" :x2="width" :y1="y(0)" :y2="y(0)" class="text-foreground" stroke="currentColor" stroke-width="1.5" stroke-dasharray="6 4" />
      <g class="fill-muted-foreground text-[11px]" text-anchor="end">
        <text v-for="t in named" :key="t" :x="width - 16" :y="y(t) - 5">{{ t }} m</text>
        <text :x="width - 16" :y="y(0) + 16" class="fill-foreground">usual level</text>
      </g>
    </svg>
  </div>
</template>
