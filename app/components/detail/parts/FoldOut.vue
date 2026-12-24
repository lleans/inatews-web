<script setup lang="ts">
/* Longer or more technical material, closed until someone asks for it. */
import { ChevronDown } from '@lucide/vue'

defineProps<{ title: string }>()
</script>

<template>
  <details class="group border-t border-border">
    <summary class="t-body flex min-h-14 list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
      {{ title }}
      <ChevronDown class="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div class="t-caption space-y-3 pb-8 pt-2"><slot /></div>
  </details>
</template>
