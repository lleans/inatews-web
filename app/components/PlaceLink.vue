<script setup lang="ts">
/* A place as its coordinates, which open it in Google Maps: the same quiet line for a quake, a station and a gauge.
   As exact as it was published, and never more than 100 m. */
import { computed } from 'vue'
import OutLink from '~/components/OutLink.vue'
import { digitsOf, formatPlace, mapsUrl, type LatLon } from '~/lib/geo'

const { at } = defineProps<{ at: LatLon }>()
const position = computed(() => formatPlace(at, Math.min(3, digitsOf(at))))
</script>

<template>
  <OutLink :href="mapsUrl(at)" tip="Open in Google Maps" :aria-label="`${position}, open in Google Maps`" class="tabular-nums">{{ position }}</OutLink>
</template>
