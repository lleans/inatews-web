<script setup lang="ts">
/* Down to which depth, in steps of 15 km. The last step is no limit. */
import { computed } from 'vue'
import StepSlider from './StepSlider.vue'

const [STEP, ANY] = [15, 315]

/** In km. undefined: any depth. A stored one may lie between two steps, and is kept until the thumb is moved. */
const depth = defineModel<number | undefined>({ required: true })
const at = computed({
  get: () => depth.value ?? ANY,
  set: (km) => { depth.value = km < ANY ? km : undefined },
})
const words = computed(() => (depth.value === undefined ? 'Any' : `${depth.value} km`))
/** Every fourth step: 300 has no room beside "Any". */
const mark = (km: number) => (km === ANY ? 'Any' : km % 60 === 0 && km < 300 ? String(km) : '')
</script>

<template>
  <StepSlider v-model="at" label="Maximum depth" :min="STEP" :max="ANY" :step="STEP" :shown="words" :spoken="words" :mark="mark" :note="depth === undefined ? undefined : 'Tsunami warnings at any depth'" />
</template>
