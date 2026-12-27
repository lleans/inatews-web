<script setup lang="ts">
/* Which BMKG stations caught it, and when? */
import type { DetailImage, QuakeDetail } from '~/types/api'
import { computed, ref } from 'vue'
import BmkgImage from '~/components/detail/parts/BmkgImage.vue'
import EstimateMark from '~/components/EstimateMark.vue'
import FigureRow from '~/components/detail/parts/FigureRow.vue'
import FoldOut from '~/components/detail/parts/FoldOut.vue'
import KeyFigure from '~/components/detail/parts/KeyFigure.vue'
import MissingNote from '~/components/detail/parts/MissingNote.vue'
import { Button } from '~/components/ui/button'
import { showStations, type StationPin } from '~/composables/useMapOverlay'
import { stationRows } from '~/lib/arrivals'
import { wibSeconds } from '~/lib/format'
import { after, arrivalNote, firstRecorded, firstStation, formatKm, ISC, keepIfSame, shortName, stationGroups, stationPins, type GfzState } from '~/lib/stationList'
import SourceList from '~/components/detail/parts/SourceList.vue'
import StationTable from './stations/StationTable.vue'
import { useStationData } from './stations/useStationData'
import WaveStrip from './stations/WaveStrip.vue'

const { detail } = defineProps<{ detail: QuakeDetail }>()

const PICTURES: Partial<Record<DetailImage['kind'], string>> = {
  'station-map': 'Yellow: stations. Red star: the quake.',
  'station-list': 'Station list, in Indonesian',
}
const FIRST = 5
const ON_STRIP = 24

const { stations, failed, retry, arrivals, young } = useStationData(String(useRoute().params.id), () => detail.quake)
const all = ref(false)

const origin = computed(() => Date.parse(detail.quake.time))
const rows = computed(() => (stations.value ? stationRows(detail.quake, stations.value, arrivals.value?.picks ?? [], detail.shaking) : []))
const first = computed(() => firstStation(rows.value))
const recorded = computed(() => firstRecorded(rows.value))
const groups = computed(() => stationGroups(rows.value))
/** The first station leads. */
const listed = computed(() => [...groups.value.measured, ...groups.value.expected].sort((a, b) => Number(b === first.value) - Number(a === first.value)))
const timed = computed(() => rows.value.some(r => r.pSeen || r.sSeen))
const gfz = computed<GfzState>(() => {
  if (!arrivals.value) return 'loading'
  // picks from stations we cannot place are of no use to the reader
  return arrivals.value.state === 'found' && !timed.value ? 'none' : arrivals.value.state
})
const sources = computed(() => [
  { what: 'Stations and shaking', from: 'BMKG' },
  ISC,
  ...(arrivals.value?.gfzId && timed.value ? [{ what: 'Arrival times', from: 'GFZ GEOFON', url: `https://geofon.gfz.de/eqinfo/event.php?id=${encodeURIComponent(arrivals.value.gfzId)}` }] : []),
  { what: 'Times marked ≈', from: 'estimated (IASP91)' },
])
const pictures = computed(() => detail.images.flatMap(i => (PICTURES[i.kind] ? [{ url: i.url, caption: PICTURES[i.kind]! }] : [])))

const { activeStation } = showStations(computed<StationPin[] | null>(old => keepIfSame(stations.value ? stationPins(listed.value, origin.value, first.value) : null, old)))
</script>

<template>
  <div class="space-y-12">
    <div v-if="!stations" class="h-72 animate-pulse rounded-xl bg-muted" role="status"><span class="sr-only">Loading stations</span></div>
    <template v-else-if="first">
      <FigureRow>
        <KeyFigure :value="shortName(first)" name lang="id" class="text-first">{{ first.pSeen ? 'first station' : 'expected first' }}, {{ formatKm(first.km) }}</KeyFigure>
        <KeyFigure :value="after(first.p, origin)" :estimate="!first.pSeen">after the quake</KeyFigure>
        <KeyFigure v-if="recorded && recorded !== first" :value="shortName(recorded)" name lang="id">first recorded, {{ after(recorded.p, origin) }}</KeyFigure>
        <KeyFigure v-else :value="wibSeconds(first.p)" :estimate="!first.pSeen">first wave, WIB</KeyFigure>
      </FigureRow>
      <div>
        <p class="t-caption mb-6 flex flex-wrap gap-x-5 gap-y-1">
          <span v-if="timed" class="flex items-center gap-1.5"><i class="size-2.5 rounded-full bg-foreground" aria-hidden="true" />recorded</span>
          <span class="flex items-center gap-1.5"><i class="size-2.5 rounded-full border-[1.5px] border-foreground/60" aria-hidden="true" />or <EstimateMark /> estimated</span>
          <span role="status">{{ arrivalNote(gfz, young) }}</span>
        </p>
        <WaveStrip v-model:active="activeStation" :rows="listed.slice(0, ON_STRIP)" :origin="origin" :first="first.code" />
      </div>
      <section aria-label="Stations">
        <StationTable v-model:active="activeStation" :rows="all ? listed : listed.slice(0, FIRST)" :origin="origin" :first="first" />
        <Button v-if="!all && listed.length > FIRST" variant="outline" class="mt-4" @click="all = true">Show all {{ listed.length }}</Button>
      </section>
    </template>
    <div v-if="failed" role="alert">
      <MissingNote>Stations unavailable</MissingNote>
      <Button variant="outline" class="mt-3" @click="retry">Try again</Button>
    </div>
    <div>
      <FoldOut v-if="pictures.length" title="BMKG’s station pictures">
        <div class="grid gap-6 sm:grid-cols-2">
          <BmkgImage v-for="picture in pictures" :key="picture.url" :src="picture.url" :alt="picture.caption" :caption="picture.caption" />
        </div>
      </FoldOut>
      <SourceList :sources="sources" />
    </div>
  </div>
</template>
