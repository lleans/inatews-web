<script setup lang="ts">
/* From which magnitude. It rests on half steps only, also while it is dragged: it leaves one when the finger is nearer
   to the next. */
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
import { useId } from 'vue'
import { fromMag } from '~/lib/area'

const [MIN, MAX, STEP] = [2, 7, 0.5]
const MARKS = Array.from({ length: (MAX - MIN) / STEP + 1 }, (_, i) => MIN + i * STEP)

/** `note`: a few words below it. */
defineProps<{ note?: string }>()
/** A stored one may lie between two steps or beyond the ends. It is shown as it is, and kept until the thumb is moved. */
const value = defineModel<number>({ required: true })
const id = useId()

/** How far along the track. */
const along = (mag: number) => `${Math.min(1, Math.max(0, (mag - MIN) / (MAX - MIN))) * 100}%`

// a finger that turns out to scroll the page has chosen nothing
let before = value.value
const press = () => { before = value.value }
const cancel = () => { value.value = before }
</script>

<template>
  <div>
    <div class="flex items-baseline justify-between">
      <span :id="`${id}-label`" class="eyebrow">From magnitude</span>
      <span class="text-base font-semibold tabular-nums tracking-tight" aria-hidden="true">{{ fromMag(value) }}</span>
    </div>
    <!-- wider than the text by as much as the thumb is wider than its knob, so that the knob ends where the text does -->
    <SliderRoot
      class="group relative -mx-2.5 block h-15 touch-pan-y select-none" :min="MIN" :max="MAX" :step="STEP"
      :model-value="[value]" @update:model-value="chosen => { value = chosen![0]! }" @pointerdown.capture="press" @pointercancel="cancel"
    >
      <!-- the part to grab jumps, as a drag is measured from where it stands; the part to see glides after it -->
      <SliderThumb class="top-0 size-11 outline-none" :aria-labelledby="`${id}-label`" :aria-valuetext="String(value)" :aria-describedby="note ? `${id}-note` : undefined" />
      <span class="pointer-events-none absolute inset-x-5.5 inset-y-0" aria-hidden="true">
        <SliderTrack class="absolute inset-x-0 top-5 h-1 rounded-full bg-muted">
          <SliderRange class="absolute h-full rounded-full bg-primary transition-[right] duration-150 ease-entrance" />
        </SliderTrack>
        <span v-for="mark in MARKS" :key="mark" class="absolute top-9 flex -translate-x-1/2 flex-col items-center gap-1" :style="{ left: along(mark) }">
          <i class="w-px bg-muted-foreground/60" :class="Number.isInteger(mark) ? 'h-1.5' : 'h-1'" />
          <span v-if="Number.isInteger(mark)" class="text-[11px] leading-none tabular-nums" :class="mark === value ? 'font-semibold text-foreground' : 'text-muted-foreground'">{{ mark }}</span>
        </span>
        <i class="absolute top-2.5 size-6 -translate-x-1/2 rounded-full border-2 border-primary bg-card shadow-sm transition-[left] duration-150 ease-entrance group-has-[:focus-visible]:outline-2 group-has-[:focus-visible]:outline-offset-2 group-has-[:focus-visible]:outline-ring" :style="{ left: along(value) }" />
      </span>
    </SliderRoot>
    <p v-if="note" :id="`${id}-note`" class="t-caption mt-1.5">{{ note }}</p>
  </div>
</template>
