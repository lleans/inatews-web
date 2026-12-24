<script setup lang="ts">
/* Automatic is a hollow grey circle, checked by an analyst a filled square. Draw inside an <svg>. */
const { x, y, manual, r = 4 } = defineProps<{ x: number, y: number, manual: boolean, r?: number }>()
</script>

<template>
  <rect v-if="manual" :x="x - r + 0.5" :y="y - r + 0.5" :width="2 * r - 1" :height="2 * r - 1" class="fill-foreground stroke-card" />
  <circle v-else :cx="x" :cy="y" :r="r - 0.5" class="fill-card stroke-muted-foreground" stroke-width="1.6" />
</template>
