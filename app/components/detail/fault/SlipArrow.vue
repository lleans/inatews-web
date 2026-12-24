<script setup lang="ts">
import { computed } from 'vue'

const { from, to } = defineProps<{ from: [number, number], to: [number, number] }>()

const path = computed(() => {
  const [[x1, y1], [x2, y2]] = [from, to]
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const head = (side: number) => `${x2 - 9 * Math.cos(angle + side)},${y2 - 9 * Math.sin(angle + side)}`
  return `M${x1},${y1}L${x2},${y2}M${head(0.5)}L${x2},${y2}L${head(-0.5)}`
})
</script>

<template>
  <path class="fill-none stroke-foreground" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" :d="path" />
</template>
