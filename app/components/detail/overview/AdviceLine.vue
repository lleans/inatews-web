<script setup lang="ts">
/* One line of BMKG's advice: our translation when the sentence is a known one, its own words on a tap. */
import { Megaphone } from '@lucide/vue'
import { ref } from 'vue'
import type { instructions } from '~/lib/overview'

defineProps<{ line: ReturnType<typeof instructions>[number] }>()
const open = ref(false)
</script>

<template>
  <button type="button" class="t-body flex w-full gap-3 text-left" :aria-expanded="open" @click="open = !open">
    <Megaphone class="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    <span class="min-w-0">
      <span v-if="line.english" class="block">{{ line.english }}</span>
      <q v-if="open || !line.english" lang="id" class="block" :class="[!open && 'line-clamp-1', line.english && 't-caption mt-1']">{{ line.text }}</q>
    </span>
  </button>
</template>
