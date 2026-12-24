<script setup lang="ts">
/* "About this data": who each kind of data comes from, one line each, and nothing else. */
import FoldOut from './FoldOut.vue'

export interface Source { what: string, from: string, url?: string }
defineProps<{ sources: Source[] }>()
</script>

<template>
  <FoldOut title="About this data">
    <ul class="space-y-1">
      <li v-for="{ what, from, url } in sources" :key="`${what} ${from}`">
        {{ what }}: <a v-if="url" :href="url" target="_blank" rel="noreferrer" class="text-foreground underline underline-offset-4">{{ from }}</a><span v-else class="text-foreground">{{ from }}</span>
      </li>
    </ul>
  </FoldOut>
</template>
