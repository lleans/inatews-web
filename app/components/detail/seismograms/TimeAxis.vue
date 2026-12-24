<script setup lang="ts">
/* Time since the quake, or clock time when showing the last 10 minutes. */
import { useElementSize } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import { wibClock } from '~/lib/format'

const { from, to, origin, rolling } = defineProps<{ from: number, to: number, origin: number, rolling: boolean }>()

const axis = useTemplateRef('axis')
const { width } = useElementSize(axis)

const ticks = computed(() => {
  const zero = rolling ? 0 : origin
  const want = (to - from) / 1000 / Math.max(2, width.value / 85)
  const step = [15, 30, 60, 120, 180, 300, 600].find(s => s >= want) ?? 900
  const out: { at: number, text: string }[] = []
  for (let t = Math.ceil((from - zero) / (step * 1000)) * step * 1000 + zero; t <= to; t += step * 1000) {
    const seconds = (t - origin) / 1000
    const after = seconds === 0 ? 'quake' : step < 60 ? `+${seconds} s` : `${seconds > 0 ? '+' : ''}${seconds / 60} min`
    out.push({ at: ((t - from) / (to - from)) * 100, text: rolling ? wibClock(t) : after })
  }
  return out
})
</script>

<template>
  <div ref="axis" class="t-caption relative h-5 overflow-hidden tabular-nums" aria-hidden="true">
    <span
      v-for="tick in ticks" :key="tick.text" class="absolute top-0 whitespace-nowrap"
      :class="tick.at < 6 ? '' : tick.at > 94 ? '-translate-x-full' : '-translate-x-1/2'" :style="{ left: `${tick.at}%` }"
    >{{ tick.text }}</span>
  </div>
</template>
