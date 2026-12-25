<script setup lang="ts">
/* How did BMKG's estimate change? */
import type { QuakeDetail } from '~/types/api'
import { MapPin } from '@lucide/vue'
import { computed, inject, ref } from 'vue'
import { Button } from '~/components/ui/button'
import { useMapHandle } from '~/composables/useMapHandle'
import { showTrack, type TrackPoint } from '~/composables/useMapOverlay'
import { useMinute } from '~/composables/useNow'
import { formatMag } from '~/lib/format'
import { formatPlace } from '~/lib/geo'
import { trackOf, wandered, type Series } from '~/lib/revisionChart'
import { formatKm, moved, revisionPoints, revisionSteps, type RevisionPoint } from '~/lib/revisions'
import { LOWER } from '~/components/panel'
import FigureRow from './parts/FigureRow.vue'
import InfoTip from './parts/InfoTip.vue'
import KeyFigure from './parts/KeyFigure.vue'
import MissingNote from './parts/MissingNote.vue'
import SegmentedSwitch from './parts/SegmentedSwitch.vue'
import SourceList from './parts/SourceList.vue'
import TabSection from './parts/TabSection.vue'
import ChartMark from './updates/ChartMark.vue'
import EstimateChart from './updates/EstimateChart.vue'
import RevisionLog from './updates/RevisionLog.vue'
import StepList from './updates/StepList.vue'
import { noteLines } from './updates/words'

const { detail } = defineProps<{ detail: QuakeDetail }>()

const SERIES: { id: Series, label: string }[] = [{ id: 'mag', label: 'Magnitude' }, { id: 'depth', label: 'Depth, km' }, { id: 'phases', label: 'Readings' }]
const series = ref<Series>('mag')

const points = computed(() => revisionPoints(detail.revisions, detail.quake.time))
const steps = computed(() => revisionSteps(points.value).filter(row => 'point' in row))
const first = computed(() => points.value.find(p => p.mag !== null))
const latest = computed(() => points.value.findLast(p => p.mag !== null))
const published = computed(() => detail.quake.mag ?? latest.value?.mag ?? null)
const now = useMinute()
const young = computed(() => now.value - Date.parse(detail.quake.time) < 3600e3)

/* ----- the path on the big map ----- */

const path = computed(() => trackOf(points.value))
const move = computed(() => {
  const { located } = path.value
  return located.length > 1 ? moved(located[0]!, located.at(-1)!) : null
})
const onMap = computed<TrackPoint[] | null>((before) => {
  const { located } = path.value
  if (located.length < 2 || wandered(located) < 0.5) return null
  const next = located.map(({ lat, lon, i }) => {
    const point = points.value[i]!
    return { lat, lon, checked: point.manual, title: formatPlace({ lat, lon }), lines: noteLines(point) }
  })
  // the same path again must not redraw the marks under the reader
  return before && JSON.stringify(before) === JSON.stringify(next) ? before : next
})
const { activePoint } = showTrack(onMap)

const map = useMapHandle()
const lowerPanel = inject(LOWER)
function showPath() {
  map.value?.fitTrack()
  lowerPanel?.()
}

/* ----- which revision the reader means, on the chart, in the list and on the map ----- */

const pointed = ref<number | null>(null)
const active = computed(() => {
  const k = activePoint.value
  if (pointed.value !== null && (k === null || path.value.indexOf(pointed.value) === k)) return pointed.value
  return k === null ? null : path.value.located[k]?.i ?? null
})
function point(i: number) {
  pointed.value = i
  if (onMap.value) activePoint.value = path.value.indexOf(i)
}
function pointStep(step: RevisionPoint) {
  point(points.value.indexOf(step))
}
function leave() {
  pointed.value = null
  activePoint.value = null
}
</script>

<template>
  <div class="space-y-12">
    <template v-if="points.length > 1">
      <div class="space-y-4">
        <FigureRow>
          <KeyFigure v-if="first && published !== null" :value="formatMag(first.mag) === formatMag(published) ? formatMag(published) : `${formatMag(first.mag)} → ${formatMag(published)}`">magnitude{{ formatMag(first.mag) === formatMag(published) ? ', first and now' : '' }}</KeyFigure>
          <KeyFigure :value="String(steps.length - 1)">{{ steps.length === 2 ? 'change' : 'changes' }}</KeyFigure>
          <KeyFigure v-if="move && move.km >= 0.5" :value="`${formatKm(move.km)} km`">moved {{ move.direction }}</KeyFigure>
        </FigureRow>
        <p v-if="young" class="t-caption">New, may still change.</p>
      </div>

      <section v-if="published !== null && first" aria-label="Estimates over time">
        <div class="mb-6 flex items-center gap-3">
          <SegmentedSwitch v-model="series" :options="SERIES" label="What the chart shows" class="max-[359px]:*:px-2" />
          <InfoTip label="About the magnitudes">
            MLv, mb and Mw measure differently. A dashed jump: BMKG switched.
            Dotted line: BMKG’s published M{{ formatMag(published) }}.
            <template v-if="latest && formatMag(latest.mag) !== formatMag(published)">Its log ends at M{{ formatMag(latest.mag) }}{{ latest.magType ? ` (${latest.magType})` : '' }}.</template>
          </InfoTip>
        </div>
        <EstimateChart :points="points" :series="series" :published="published" :active="active" @point="point" @leave="leave" />
        <p class="t-caption mt-4 flex flex-wrap gap-x-5">
          <span v-for="manual in [false, true]" :key="String(manual)" class="inline-flex items-center gap-1.5">
            <svg width="10" height="10" aria-hidden="true"><ChartMark :x="5" :y="5" :manual="manual" /></svg>{{ manual ? 'checked' : 'automatic' }}
          </span>
        </p>
        <Button v-if="map && onMap" variant="outline" class="mt-6" @click="showPath"><MapPin aria-hidden="true" />Path on the map</Button>
      </section>
      <MissingNote v-else>No magnitude yet.</MissingNote>

      <TabSection title="What changed"><StepList :steps="steps" :active="active === null ? null : points[active]!" @point="pointStep" @leave="leave" /></TabSection>
    </template>
    <MissingNote v-else-if="points.length">No changes so far.</MissingNote>
    <MissingNote v-else-if="detail.incomplete">The log did not load.</MissingNote>
    <MissingNote v-else>No log from BMKG{{ young ? ' yet' : '' }}.</MissingNote>

    <div>
      <RevisionLog v-if="points.length" :rows="detail.revisions" />
      <SourceList :sources="[{ what: 'Revisions', from: 'BMKG' }]" />
    </div>
  </div>
</template>
