<script setup lang="ts">
/* The note at a station: this quake there, what it has recorded before, and where it stands. Distance is on the line
   to the quake. */
import type { Station } from '~/types/api'
import { ChevronRight } from '@lucide/vue'
import { computed } from 'vue'
import Elevation from '~/components/Elevation.vue'
import { useMapOverlay, type StationPin } from '~/composables/useMapOverlay'
import { useStationHistory } from '~/composables/useStationHistory'
import { digitsOf, formatPlace } from '~/lib/geo'
import { stationCode, summary } from '~/lib/stationHistory'
import { DOUBTFUL } from '~/lib/stationList'

const { pin } = defineProps<{ pin: StationPin }>()
const { history, past, openStation } = useStationHistory()
const { activeStation } = useMapOverlay()
/** The panel now says all of it, so the note need not cover the map. */
function open() {
  openStation(pin.code)
  activeStation.value = null
}
const before = computed(() => past(pin.code))
/** As its history describes it, where it has one. */
const station = computed<Partial<Station>>(() => history.value?.stations[pin.code] ?? pin)
</script>

<template>
  <strong :lang="stationCode(pin.code) ? 'id' : undefined">{{ pin.title }}</strong>
  <p>{{ pin.detail }}</p>
  <p v-if="before.length">{{ summary(before) }}</p>
  <p v-if="station.doubtful">{{ DOUBTFUL }}</p>
  <p v-else class="flex flex-wrap gap-x-3 tabular-nums"><span>{{ formatPlace(pin, digitsOf(pin)) }}</span><Elevation :at="station" /></p>
  <!-- without a mouse the first tap only shows this note -->
  <button v-if="stationCode(pin.code)" type="button" class="pointer-events-auto mt-1 hidden min-h-11 w-full items-center justify-between border-t border-border text-[13px] font-medium text-foreground [@media(hover:none)]:flex" @click="open">
    Open station<ChevronRight class="size-4" aria-hidden="true" />
  </button>
</template>
