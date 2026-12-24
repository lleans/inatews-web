<script setup lang="ts">
/* Map view of the break along `strike`. left: the other side moved to your left. */
import { computed } from 'vue'
import './sketch.css'
import SlipArrow from './SlipArrow.vue'

const { strike, left } = defineProps<{ strike: number, left: boolean }>()

// before turning to the strike, the break runs up the page and the upper block is on the right
const halves = computed(() => [-1, 1].map((side) => {
  const reach = side * (left ? 1 : -1) * 22
  return {
    side,
    shift: { '--dx': '0px', '--dy': `${side * (left ? -12 : 12)}px` },
    rock: `M0,-72A72,72 0 0 ${side > 0 ? 1 : 0} 0,72Z`,
    layer: `M0,-9H${side * 71.4}V9H0Z`,
    from: [side * 30, reach] as [number, number],
    to: [side * 30, -reach] as [number, number],
  }
}))
</script>

<template>
  <svg
    width="200" height="172" viewBox="20 6 200 172" class="sketch h-auto max-w-full" role="img"
    :aria-label="`Simplified map view, north up: the two sides of a break running at ${Math.round(strike)}° slid past each other, ${left ? 'left' : 'right'}-lateral.`"
  >
    <g :transform="`translate(120,92) rotate(${strike})`">
      <g v-for="half in halves" :key="half.side" class="moved" :style="half.shift">
        <path class="rock" :d="half.rock" />
        <path class="layer" :d="half.layer" />
        <SlipArrow :from="half.from" :to="half.to" />
      </g>
    </g>
    <SlipArrow class="word" :from="[210, 44]" :to="[210, 14]" />
    <text class="word fill-muted-foreground" x="210" y="58" text-anchor="middle">N</text>
  </svg>
</template>
