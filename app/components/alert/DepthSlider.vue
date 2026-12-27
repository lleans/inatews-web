<script setup lang="ts">
/* Down to which depth, in steps of 25 km. The last step is no limit. */
import { computed } from 'vue'
import StepSlider from './StepSlider.vue'

const [STEP, ANY] = [25, 325]

/** In km. undefined: any depth. */
const depth = defineModel<number | undefined>({ required: true })
const at = computed({
  get: () => depth.value ?? ANY,
  set: (km) => { depth.value = km < ANY ? km : undefined },
})
const words = computed(() => (depth.value === undefined ? 'Any' : `${depth.value} km`))
/** 300 has no room beside "Any". */
const mark = (km: number) => (km === ANY ? 'Any' : km % 50 === 0 && km < 300 ? String(km) : '')
</script>

<template>
  <StepSlider v-model="at" label="Maximum depth" :min="STEP" :max="ANY" :step="STEP" :shown="words" :spoken="words" :mark="mark" :note="depth === undefined ? undefined : 'Tsunami warnings at any depth'" />
</template>
