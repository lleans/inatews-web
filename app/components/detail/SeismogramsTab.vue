<script setup lang="ts">
/* What did the instruments record? */
import type { QuakeDetail } from '~/types/api'
import { computed } from 'vue'
import { Button } from '~/components/ui/button'
import { showStations, type StationPin } from '~/composables/useMapOverlay'
import { after, reach } from '~/lib/stationList'
import FigureRow from './parts/FigureRow.vue'
import KeyFigure from './parts/KeyFigure.vue'
import MissingNote from './parts/MissingNote.vue'
import LiveControls from './seismograms/LiveControls.vue'
import TraceDetails from './seismograms/TraceDetails.vue'
import TraceStack from './seismograms/TraceStack.vue'
import { useFirstStation } from './stations/useFirstStation'
import { useSeismograms, type Row } from './seismograms/useSeismograms'
import { clearCount, distance } from './seismograms/words'

const { detail } = defineProps<{ detail: QuakeDetail }>()

const { view, rows, without, loaded, raw, age, follow, showMore, retry } = useSeismograms(() => detail)

const { first } = useFirstStation(() => detail)

const nearest = computed(() => rows.value[0])
const clear = computed(() => (view.value.rolling ? null : clearCount(rows.value)))
const waiting = computed(() => rows.value.filter(r => r.state === 'loading').length)

function pin(row: Row, pending: boolean): StationPin {
  const seen = row.state === 'none' ? row.words : !row.trace
    ? (pending ? 'Loading' : 'No recording')
    : row.state === 'clear' ? 'Recorded, shaking visible' : row.state === 'weak' ? 'Recorded, too weak to see' : 'Recorded'
  const { code, lat, lon, elevation } = row
  return { code, lat, lon, elevation, title: `${row.place} (${code})`, detail: seen, reach: reach(row.km, row.travel.p, false), recorded: Boolean(row.trace), tone: 'none' }
}

/* The map moves to the pins whenever they change, so they only change when the list does or everything has answered. It
   shows the first few of them: those with a recording. */
const pins = computed<StationPin[]>((old) => {
  const pending = loaded.value < rows.value.length
  const next = [...rows.value, ...without.value].map(row => pin(row, pending))
  if (old && pending && old.map(p => p.code).join() === next.map(p => p.code).join()) return old
  return old && JSON.stringify(old) === JSON.stringify(next) ? old : next
})
const { activeStation } = showStations(pins)
</script>

<template>
  <MissingNote v-if="!detail.seismographs?.stations.length">Seismographs unavailable</MissingNote>
  <div v-else class="space-y-12">
    <!-- room for a name of two lines, so nothing below it moves when the first station has nothing and the next one takes its place -->
    <FigureRow v-if="nearest" class="min-h-24 lg:min-h-23">
      <KeyFigure :value="nearest.place.split(',')[0]!" name>nearest recording, {{ distance(nearest.km) }}</KeyFigure>
      <KeyFigure :value="after(nearest.travel.p * 1000, 0)" estimate>first wave there</KeyFigure>
      <!-- last, and holding its place while unknown, so nothing moves when the recordings arrive -->
      <KeyFigure :value="`${clear?.clear ?? 0} of ${clear?.of ?? rows.length}`" :class="!clear && 'invisible'">clear recordings</KeyFigure>
    </FigureRow>

    <section aria-label="Recordings">
      <LiveControls v-model:raw="raw" :view="view" :waiting="waiting" :total="rows.length" @follow="follow" />
      <TraceStack v-model:active="activeStation" class="mt-2" :rows="rows" :without="without" :view="view" :age="age" :first="first?.code" @retry="retry" />
      <Button v-if="view.hasMore" variant="outline" class="mt-6" @click="showMore">Show more stations</Button>
    </section>

    <TraceDetails :rows="rows" :without="without" :networks="detail.seismographs.networks" :rolling="view.rolling" />
  </div>
</template>
