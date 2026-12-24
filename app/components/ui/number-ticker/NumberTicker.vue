<script setup lang="ts">
/* From Inspira UI's Number Ticker (https://inspira-ui.com), changed so it never shows a wrong
   number on arrival: it starts at the value and only counts when the value changes. */
import { TransitionPresets, usePreferredReducedMotion, useTransition } from '@vueuse/core'
import { computed } from 'vue'

const { value, decimals = 0 } = defineProps<{ value: number, decimals?: number }>()

const calm = usePreferredReducedMotion()
const shown = useTransition(() => value, {
  duration: 700,
  transition: TransitionPresets.easeOutCubic,
  disabled: computed(() => calm.value === 'reduce'),
})
</script>

<template>
  <span class="tabular-nums">
    <span aria-hidden="true">{{ shown.toFixed(decimals) }}</span>
    <span class="sr-only">{{ value.toFixed(decimals) }}</span>
  </span>
</template>
