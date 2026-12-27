<script setup lang="ts">
/* How high a station stands, beside its coordinates, as its network publishes it. Nothing where that is not known.
   A few stand on the sea floor. */
import type { Elevated } from '~/types/api'
import { computed } from 'vue'

const { at } = defineProps<{ at: Elevated }>()
const words = computed(() => {
  const metres = at.elevation!
  const rounded = Math.round(metres).toLocaleString('en-US').replace('-', '−')
  return `${Math.abs(metres) < 10 ? 'under 10' : rounded} m elevation`
})
</script>

<template>
  <span v-if="at.elevation !== undefined" class="whitespace-nowrap">{{ words }}</span>
</template>
