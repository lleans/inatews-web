<script setup lang="ts">
/* Says when the list may be out of date, and goes away by itself. */
import { computed } from 'vue'
import { useQuakes } from '~/composables/useQuakes'
import { wibClock } from '~/lib/format'

const { state, source } = useQuakes()
const text = computed(() => {
  if (state.value === 'offline') return 'No connection. List may be outdated.'
  if (state.value !== 'late' && state.value !== 'down') return ''
  const { lastOkAt } = source.value
  return `${lastOkAt ? `No new data from BMKG since ${wibClock(lastOkAt)} WIB` : 'No data from BMKG'}. List may be outdated.`
})
</script>

<template>
  <p v-if="text" class="mx-4 mt-4 rounded-xl border border-warm/50 bg-warm/10 px-3 py-2 text-[13px] leading-snug lg:mx-5" role="status">
    {{ text }}
  </p>
</template>
