<script setup lang="ts">
/* From which magnitude, in half steps. */
import StepSlider from './StepSlider.vue'
import { fromMag } from '~/lib/area'

/** `note`: a few words below it. */
defineProps<{ note?: string }>()
const value = defineModel<number>({ required: true })
const whole = (mag: number) => (Number.isInteger(mag) ? String(mag) : '')
</script>

<template>
  <StepSlider v-model="value" label="From magnitude" :min="2" :max="7" :step="0.5" :shown="fromMag(value)" :spoken="String(value)" :mark="whole" :note="note" />
</template>
