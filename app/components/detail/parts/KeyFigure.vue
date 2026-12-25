<script setup lang="ts">
/* One figure and, in the slot, the few words that say what it is. An estimate of ours is lighter and starts with ≈.
   `name`: the value is a place, may take two lines, and gives way where the row has no room. `lang` is that of the value. */
import EstimateMark from '~/components/EstimateMark.vue'

const { estimate = false, name = false } = defineProps<{ value: string, estimate?: boolean, name?: boolean, lang?: string }>()
</script>

<template>
  <div class="flex min-w-min flex-col-reverse justify-end gap-1">
    <dt class="t-caption max-w-44 text-pretty"><slot /></dt>
    <dd class="t-figure" :class="[estimate && 'font-light', name ? 'text-balance' : 'whitespace-nowrap']" :lang="lang"><EstimateMark v-if="estimate" class="mr-1.5" /><span v-if="name" class="text-[length:var(--name-size,1em)] [overflow-wrap:var(--name-wrap,normal)]">{{ value }}</span><template v-else>{{ value }}</template></dd>
  </div>
</template>
