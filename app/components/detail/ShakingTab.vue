<script setup lang="ts">
/* How strong was it, and where? */
import type { DetailImage, QuakeDetail } from '~/types/api'
import { computed } from 'vue'
import { showStations, type StationPin } from '~/composables/useMapOverlay'
import { formatGal, mmiLabel, mmiWord, peakGal } from '~/lib/shaking'
import { chartPoints, shakingPins } from '~/lib/shakingChart'
import { keepIfSame } from '~/lib/stationList'
import BmkgImage from './parts/BmkgImage.vue'
import FigureRow from './parts/FigureRow.vue'
import FoldOut from './parts/FoldOut.vue'
import KeyFigure from './parts/KeyFigure.vue'
import MissingNote from './parts/MissingNote.vue'
import SourceList from './parts/SourceList.vue'
import TabSection from './parts/TabSection.vue'
import ReadingsTable from './shaking/ReadingsTable.vue'
import ShakingChart from './shaking/ShakingChart.vue'
import StrongestList from './shaking/StrongestList.vue'

const { detail } = defineProps<{ detail: QuakeDetail }>()

const REVIEWED: Partial<Record<DetailImage['kind'], string>> = {
  'shakemap-print': 'Print version. Triangles: stations.',
  'impact': 'MMI by district, in Indonesian.',
  'report': 'Impact sheet, in Indonesian.',
}
const KEY = [
  { look: 'bg-hot-solid', text: 'VII and up, damage' },
  { look: 'bg-warm-solid', text: 'IV–VI, light to strong' },
  { look: 'bg-foreground', text: 'II–III, weak' },
  { look: 'border border-muted-foreground bg-muted', text: 'I, not felt' },
]

const felt = computed(() => detail.felt[0])
const strongest = computed(() => detail.shaking[0])
const points = computed(() => chartPoints(detail.shaking))
const shakemap = computed(() => detail.images.find(i => i.kind === 'shakemap'))
const reviewed = computed(() => detail.images.flatMap(({ kind, url }) => (REVIEWED[kind] ? [{ url, caption: REVIEWED[kind]! }] : [])))

const { activeStation } = showStations(computed<StationPin[]>(old => keepIfSame(shakingPins(detail.shaking, detail.quake), old)))
</script>

<template>
  <div class="space-y-12">
    <FigureRow v-if="felt || strongest">
      <KeyFigure v-if="felt" :value="mmiLabel(felt.lo, felt.hi)">strongest felt, {{ mmiWord(felt.hi).toLowerCase() }}</KeyFigure>
      <template v-if="strongest">
        <KeyFigure :value="`${formatGal(peakGal(strongest))} gal`">strongest recorded</KeyFigure>
        <KeyFigure :value="String(detail.shaking.length)">stations measured it</KeyFigure>
      </template>
    </FigureRow>
    <BmkgImage
      v-if="shakemap" :key="shakemap.url" :src="shakemap.url" alt="BMKG shaking map" ratio="612 / 717"
      caption="Pale: barely felt. Red: strongest. Star: the quake."
    />
    <MissingNote v-else-if="!detail.incomplete">No shaking map from BMKG.</MissingNote>
    <TabSection v-if="detail.shaking.length" title="Strongest readings">
      <template #info>The hardest jolt recorded. 981 gal is the pull of gravity.</template>
      <StrongestList v-model:active="activeStation" :shaking="detail.shaking" />
    </TabSection>
    <div>
      <FoldOut v-if="points.length" title="Shaking against distance">
        <ShakingChart :points="points" />
        <ul class="flex flex-wrap gap-x-5 gap-y-2" aria-label="MMI levels by colour">
          <li v-for="item in KEY" :key="item.text" class="flex items-center gap-1.5"><i class="size-2.5 rounded-full" :class="item.look" aria-hidden="true" />{{ item.text }}</li>
        </ul>
      </FoldOut>
      <FoldOut v-if="detail.shaking.length" :title="`All ${detail.shaking.length} readings`">
        <ReadingsTable :shaking="detail.shaking" />
        <p>Jolts in gal. Site: ground type.</p>
      </FoldOut>
      <FoldOut v-if="reviewed.length" title="BMKG’s reviewed pictures">
        <div class="grid gap-6 sm:grid-cols-2">
          <BmkgImage v-for="image in reviewed" :key="image.url" :src="image.url" :alt="image.caption" :caption="image.caption" />
        </div>
      </FoldOut>
      <SourceList :sources="[{ what: 'Shaking', from: 'BMKG' }]" />
    </div>
  </div>
</template>
