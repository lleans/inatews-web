<script setup lang="ts">
/* Where one station stands, and how strongly it has shaken in past earthquakes. Shown in place of the tab the reader
   came from. */
import { ArrowLeft, ChevronRight } from '@lucide/vue'
import type { HistoryQuake } from '~/types/api'
import { computed, inject, ref } from 'vue'
import { NuxtLink } from '#components'
import PlaceLink from '~/components/PlaceLink.vue'
import { LOWER } from '~/components/panel'
import { Button } from '~/components/ui/button'
import { loadStationHistory, useStationHistory } from '~/composables/useStationHistory'
import { onEscape } from '~/lib/escape'
import { formatMag, wibDate } from '~/lib/format'
import { placeLang, placeName } from '~/lib/places'
import { formatGal, mmiLabel } from '~/lib/shaking'
import { showOpenStation, useMapOverlay } from '~/composables/useMapOverlay'
import { basis, strongestGal, strongestMmi } from '~/lib/stationHistory'
import { formatKm, MISPLACED, MISPLACED_NOTE, shortName } from '~/lib/stationList'
import FigureRow from './parts/FigureRow.vue'
import HistoryChart from './parts/HistoryChart.vue'
import KeyFigure from './parts/KeyFigure.vue'
import MissingNote from './parts/MissingNote.vue'

const { code, quakeId } = defineProps<{ code: string, quakeId: string, from: string }>()
const emit = defineEmits<{ back: [] }>()
const lowerPanel = inject(LOWER)
onEscape('inside', () => {
  if (!lowerPanel?.()) emit('back')
  return true
})

const FIRST = 10
const { history, failed, past } = useStationHistory()
loadStationHistory()
/** From its history; a station without one is still among the tab's pins. */
const { stations } = useMapOverlay()
const station = computed(() => {
  const known = history.value?.stations[code]
  if (known) return known
  const pin = stations.value?.find(s => s.code === code)
  return pin ? { name: pin.title.replace(` (${code})`, ''), lat: pin.lat, lon: pin.lon } : null
})
showOpenStation(() => (station.value ? { code, name: shortName(station.value), lat: station.value.lat, lon: station.value.lon } : null))

const all = ref(false)
/** The quake pointed at, in the chart or the list. */
const active = ref<string | null>(null)
const readings = computed(() => past(code))
const rows = computed(() => (all.value ? readings.value : readings.value.slice(0, FIRST)))
const charted = computed(() => readings.value.filter(r => r.mmi !== null && r.quake.mag !== null).length > 1)
const canOpen = (quake: HistoryQuake) => quake.open && quake.id !== quakeId
const mmi = computed(() => strongestMmi(readings.value))
const gal = computed(() => strongestGal(readings.value))
</script>

<template>
  <section class="space-y-8" :aria-label="`History of station ${code}`">
    <div>
      <button type="button" class="t-caption -ml-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 transition-colors hover:text-foreground" @click="emit('back')">
        <ArrowLeft class="size-4" aria-hidden="true" />{{ from }}
      </button>
      <h2 class="text-lg font-semibold leading-snug tracking-tight"><span lang="id">{{ station?.name ?? 'Station' }}</span> <span class="font-normal text-muted-foreground">{{ code }}</span></h2>
      <p v-if="MISPLACED.has(code)" class="t-caption mt-2">{{ MISPLACED_NOTE }}</p>
      <PlaceLink v-else-if="station" :at="station" class="mt-2" />
    </div>

    <template v-if="history && readings.length">
      <FigureRow>
        <KeyFigure v-if="mmi !== null" :value="mmiLabel(mmi)">strongest MMI</KeyFigure>
        <KeyFigure :value="String(readings.length)">{{ readings.length === 1 ? 'quake' : 'quakes' }} recorded</KeyFigure>
        <KeyFigure v-if="gal !== null" :value="`${formatGal(gal)} gal`">strongest jolt</KeyFigure>
      </FigureRow>
      <div v-if="charted">
        <HistoryChart v-model:active="active" :past="readings" @open="quake => canOpen(quake) && navigateTo(`/quake/${quake.id}`)" />
        <p class="t-caption mt-3 flex items-center gap-1.5"><i class="grid size-5 place-items-center rounded-full border border-foreground/55 text-[11px] font-semibold not-italic text-foreground" aria-hidden="true">I</i>number = shaking here (MMI)</p>
      </div>
      <div>
        <ol>
          <li v-for="{ quake, mmi: level, km } in rows" :key="quake.id" @pointerenter="active = quake.id" @pointerleave="active = null">
            <component
              :is="canOpen(quake) ? NuxtLink : 'div'" :to="`/quake/${quake.id}`"
              class="-mx-3 grid min-h-14 grid-cols-[2.5rem_minmax(0,1fr)_1rem] items-center gap-3 rounded-xl px-3 py-2 transition-colors" :class="active === quake.id && 'bg-foreground/5'"
            >
              <span class="t-body font-semibold"><span class="sr-only">MMI </span>{{ level === null ? '—' : mmiLabel(level) }}</span>
              <span class="min-w-0">
                <span class="t-body line-clamp-2" :lang="placeLang(quake)">{{ placeName(quake.place) }}</span>
                <span class="t-caption block">{{ [quake.id === quakeId ? 'This quake' : wibDate(quake.time), `M${formatMag(quake.mag)}`, km !== null && formatKm(km)].filter(Boolean).join(' · ') }}</span>
              </span>
              <ChevronRight v-if="canOpen(quake)" class="size-4 text-muted-foreground" aria-hidden="true" />
            </component>
          </li>
        </ol>
        <Button v-if="!all && readings.length > FIRST" variant="outline" class="mt-4" @click="all = true">Show all {{ readings.length }}</Button>
      </div>
      <p class="t-caption">{{ basis(history) }}</p>
    </template>
    <MissingNote v-else-if="history">No shaking readings from BMKG.</MissingNote>
    <div v-else-if="failed" role="alert">
      <MissingNote>The history did not load.</MissingNote>
      <Button variant="outline" class="mt-3" @click="loadStationHistory">Try again</Button>
    </div>
    <div v-else class="h-72 animate-pulse rounded-xl bg-muted" role="status"><span class="sr-only">Loading the station’s history</span></div>
  </section>
</template>
