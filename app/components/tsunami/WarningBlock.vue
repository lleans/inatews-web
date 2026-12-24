<script setup lang="ts">
/* A warning that is in force: BMKG's word and the way to its instructions, before anything else. */
import { ExternalLink, TriangleAlert } from '@lucide/vue'
import { BMKG_TSUNAMI } from '~/lib/links'

defineProps<{ headline: string }>()
</script>

<template>
  <div class="space-y-4 rounded-2xl bg-hot-solid p-6 text-white" role="alert">
    <p class="flex items-center gap-3 text-[28px] font-bold leading-tight tracking-tight"><TriangleAlert class="size-9 shrink-0" aria-hidden="true" />Tsunami warning</p>
    <p class="t-body font-medium">On the coast? Follow BMKG and local authorities now.</p>
    <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="flex h-12 items-center justify-center gap-2 rounded-full bg-white font-semibold text-black">BMKG instructions<ExternalLink class="size-4" aria-hidden="true" /></a>
    <p class="t-body" lang="id">{{ headline }}</p>
  </div>
</template>
