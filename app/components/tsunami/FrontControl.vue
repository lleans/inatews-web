<script setup lang="ts">
/* Plays the first wave on the map, with its clock. */
import { Pause, Play } from '@lucide/vue'
import { computed } from 'vue'
import EstimateMark from '~/components/EstimateMark.vue'
import Tip from '~/components/Tip.vue'
import type { FrontPlayer } from './useFront'

const props = defineProps<{ front: FrontPlayer }>()
// the page makes one player and keeps it
const { minutes, end, calm, state, playing, toggle, play, seek } = props.front
/** The calculation is good to some minutes, so the clock goes in steps of five. */
const rounded = computed(() => Math.round((minutes.value ?? 0) / 5) * 5)
const clock = computed(() => {
  const [h, min] = [Math.floor(rounded.value / 60), rounded.value % 60]
  return `+${[h && `${h} h`, (min || !h) && `${min} min`].filter(Boolean).join(' ')}`
})

let hovered = 0
/** Pointing at the button plays it; the click that often follows must not stop it again. */
function hover(e: PointerEvent) {
  if (calm.value || e.pointerType !== 'mouse' || playing.value || minutes.value !== null) return
  hovered = performance.now()
  play()
}
function press() {
  if (performance.now() - hovered > 800) toggle()
}
</script>

<template>
  <div class="flex items-center gap-4">
    <Tip :text="playing ? 'Pause' : 'Play the first wave'">
      <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform active:scale-95" @pointerenter="hover" @click="press">
        <Pause v-if="playing" class="size-4 fill-current" /><Play v-else class="size-4 translate-x-px fill-current" />
      </button>
    </Tip>
    <div class="min-w-0 flex-1">
      <p class="flex items-baseline justify-between gap-3">
        <span class="t-body font-semibold">First wave <span class="t-caption font-normal"><EstimateMark v-if="state !== 'failed'" why="Our calculation from the depth of the sea, not BMKG’s. Often 5 to 15 minutes off." class="mr-1" />{{ state === 'failed' ? 'could not be loaded' : 'calculated' }}</span></span>
        <span v-if="minutes !== null" class="t-body tabular-nums">{{ clock }}</span>
      </p>
      <input
        type="range" class="block h-6 w-full cursor-pointer accent-foreground" min="0" :max="end" step="5" :value="rounded"
        aria-label="Time after the earthquake" :aria-valuetext="minutes === null ? 'At rest' : clock" @input="seek(Number(($event.target as HTMLInputElement).value))"
      >
    </div>
  </div>
</template>
