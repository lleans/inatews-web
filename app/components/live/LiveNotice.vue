<script setup lang="ts">
/* Says when the list may be out of date, and goes away by itself. */
import { computed } from 'vue'
import { useQuakes } from '~/composables/useQuakes'
import { wibClock } from '~/lib/format'

const { state, source } = useQuakes()
const last = computed(() => (source.value.lastOkAt ? ` since ${wibClock(source.value.lastOkAt)} WIB` : ''))
const text = computed(() => {
  if (state.value === 'late') return `BMKG has not answered${last.value}. New quakes may be late.`
  if (state.value === 'down') return `BMKG has not answered${last.value}. The list may be old.`
  if (state.value === 'offline') return 'No live connection. New quakes may be late.'
  return ''
})
</script>

<template>
  <p v-if="text" class="mx-4 mt-4 rounded-xl border border-warm/50 bg-warm/10 px-3 py-2 text-[13px] leading-snug lg:mx-5" role="status">
    {{ text }}
  </p>
</template>
