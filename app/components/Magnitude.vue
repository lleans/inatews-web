<script setup lang="ts">
/* The magnitude, as plain text, with BMKG's own unit: M. It stands in front, because behind the number it reads as metres.
   Colour starts at M5, where damage becomes possible; the number always says it too. */
import { computed } from 'vue'
import { NumberTicker } from './ui/number-ticker'

const { mag, size = 'row' } = defineProps<{ mag: number | null, size?: 'small' | 'row' | 'big' }>()

/* As wide as M and two figures, so the text beside it starts at the same place in every row. */
const SIZES = { small: 'text-lg', row: 'w-13 text-[22px]', big: 'text-[52px] lg:text-[68px]' }
const strong = computed(() => mag !== null && mag >= 5)
</script>

<template>
  <span class="shrink-0 whitespace-nowrap font-semibold leading-none tracking-tight tabular-nums transition-colors duration-500" :class="[SIZES[size], strong && 'text-warm']">
    <span class="sr-only">Magnitude</span>
    <span class="mr-[0.12em] font-medium tracking-normal" :class="[size === 'big' ? 'text-[0.5em]' : 'text-[0.62em]', !strong && 'text-muted-foreground']" aria-hidden="true">M</span>
    <NumberTicker v-if="mag !== null" :value="mag" :decimals="1" />
    <template v-else><span aria-hidden="true">?</span><span class="sr-only">unknown</span></template>
  </span>
</template>
