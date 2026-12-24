<script setup lang="ts">
/* Where an instrument stands, as published, and a way to look it up. Rounded by the publisher: a station's pin may lie
   some 100 m beside it, a water gauge's 1 km or more, even in the sea. */
import { ArrowUpRight, MapPin } from '@lucide/vue'
import { digitsOf, formatPlace, mapsUrl, type LatLon } from '~/lib/geo'

defineProps<{ at: LatLon }>()
</script>

<template>
  <a :href="mapsUrl(at)" target="_blank" rel="noopener noreferrer" class="t-caption group relative inline-flex flex-wrap items-center gap-x-2 before:absolute before:-inset-x-2 before:-inset-y-3">
    <span class="flex items-center gap-1.5 tabular-nums"><MapPin class="size-3.5 shrink-0" aria-hidden="true" />{{ formatPlace(at, Math.min(3, digitsOf(at))) }}, approx.</span>
    <span class="flex items-center gap-0.5 text-foreground underline-offset-4 group-hover:underline">Google Maps<ArrowUpRight class="size-3.5" aria-hidden="true" /></span>
  </a>
</template>
