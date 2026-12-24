<script setup lang="ts">
/* One figure and, in the slot, the few words that say what it is. An estimate of ours is lighter and starts with ≈.
   `name`: the value is a place, in Indonesian, and may take two lines. */
import EstimateMark from '~/components/EstimateMark.vue'

const { estimate = false, name = false } = defineProps<{ value: string, estimate?: boolean, name?: boolean }>()
</script>

<template>
  <div class="flex min-w-min flex-col-reverse justify-end gap-1">
    <dt class="t-caption max-w-44 text-pretty"><slot /></dt>
    <dd class="t-figure" :class="[estimate && 'font-light', name ? 'text-balance' : 'whitespace-nowrap']" :lang="name ? 'id' : undefined"><EstimateMark v-if="estimate" class="mr-1.5" />{{ value }}</dd>
  </div>
</template>
