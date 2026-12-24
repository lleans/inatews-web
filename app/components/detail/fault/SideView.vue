<script setup lang="ts">
/* A cut through the ground. The block above the sloping break goes up (thrust) or down (normal). */
import { computed } from 'vue'
import './sketch.css'
import SlipArrow from './SlipArrow.vue'

const { up, dip } = defineProps<{ up: boolean, dip: number }>()

const TOP = 30, BOTTOM = 140, LEFT = 10, RIGHT = 290, MIDDLE = (LEFT + RIGHT) / 2
const FLATTEST = 27 // any flatter and the break would run out of the sides
const points = (list: [number, number][]) => list.map(p => p.join(',')).join(' ')

const view = computed(() => {
  const tilt = (Math.max(FLATTEST, Math.min(90, dip)) * Math.PI) / 180
  const ux = Math.cos(tilt), uy = Math.sin(tilt) // unit vector down the break
  const fx = (y: number) => MIDDLE + ((y - (TOP + BOTTOM) / 2) * ux) / uy // the break, falling to the right
  const block = (edge: number) => ({
    rock: points([[edge, TOP], [fx(TOP), TOP], [fx(BOTTOM), BOTTOM], [edge, BOTTOM]]),
    layer: points([[edge, 72], [fx(72), 72], [fx(96), 96], [edge, 96]]),
  })
  const by = up ? -13 : 13
  return {
    still: block(LEFT),
    moved: block(RIGHT),
    shift: { '--dx': `${ux * by}px`, '--dy': `${uy * by}px` },
    // one arrow each side of the break, pointing the way that block went
    arrows: [1, -1].map((side) => {
      const [x, y] = [fx(88) + side * uy * 17, 88 - side * ux * 17]
      const along = (up ? -1 : 1) * side * 22
      return { from: [x - along * ux, y - along * uy] as [number, number], to: [x + along * ux, y + along * uy] as [number, number] }
    }),
    top: fx(TOP),
    lowX: (LEFT + fx(124)) / 2,
    highX: (fx(52) + RIGHT) / 2,
  }
})
</script>

<template>
  <svg
    width="300" height="158" viewBox="0 0 304 158" class="sketch h-auto max-w-full" role="img"
    :aria-label="`Simplified side view: a break tilted ${Math.round(dip)}° from flat. The block above it moved ${up ? 'up' : 'down'} past the block below.`"
  >
    <polygon class="rock" :points="view.still.rock" />
    <polygon class="layer" :points="view.still.layer" />
    <g class="moved" :style="view.shift">
      <polygon class="rock" :points="view.moved.rock" />
      <polygon class="layer" :points="view.moved.layer" />
    </g>
    <SlipArrow v-for="(arrow, i) in view.arrows" :key="i" v-bind="arrow" />
    <text class="word side" :x="view.lowX" y="128" text-anchor="middle">{{ up ? 'down' : 'up' }}</text>
    <text class="word side" :x="view.highX" y="56" text-anchor="middle">{{ up ? 'up' : 'down' }}</text>
    <text class="word fill-muted-foreground" :x="view.top - 18" y="12" text-anchor="end">fault</text>
    <path class="word stroke-muted-foreground" :d="`M${view.top - 14},8L${view.top},30`" />
  </svg>
</template>
