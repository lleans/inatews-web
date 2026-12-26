<script setup lang="ts">
/* How did the ground move at the source? */
import type { QuakeDetail } from '~/types/api'
import { ArrowLeftRight } from '@lucide/vue'
import { computed } from 'vue'
import { useNow } from '~/composables/useNow'
import { movementKind } from '~/lib/fault'
import { differenceLine, KINDS, solutions, noSolution } from '~/lib/faultText'
import { formatMag } from '~/lib/format'
import Comparison from './fault/Comparison.vue'
import MovementPicture from './fault/MovementPicture.vue'
import TechnicalNumbers from './fault/TechnicalNumbers.vue'
import BmkgImage from './parts/BmkgImage.vue'
import FigureRow from './parts/FigureRow.vue'
import FoldOut from './parts/FoldOut.vue'
import KeyFigure from './parts/KeyFigure.vue'
import MissingNote from './parts/MissingNote.vue'
import SourceList from './parts/SourceList.vue'

const { detail } = defineProps<{ detail: QuakeDetail }>()
const now = useNow()

const PICTURES: Partial<Record<QuakeDetail['images'][number]['kind'], string>> = {
  focal: 'BMKG’s beachball, from its alert',
  tensor: 'BMKG’s moment tensor analysis',
}

const all = computed(() => solutions(detail))
const main = computed(() => all.value[0]) // the analysis file, when there is one
const differ = computed(() => (detail.focal && detail.tensor ? differenceLine(detail.focal, detail.tensor) : ''))
const kind = computed(() => (main.value ? KINDS[movementKind(main.value.planes)] : null))
const tilts = computed(() => [...new Set(main.value?.planes.map(p => Math.round(p.dip)))].sort((a, b) => a - b))
/** Only when it says something the header does not. */
const mw = computed(() => {
  const value = main.value?.mw
  return value == null || formatMag(value) === formatMag(detail.quake.mag) ? '' : formatMag(value)
})
const pictures = computed(() => detail.images.flatMap(i => (PICTURES[i.kind] ? [{ url: i.url, caption: PICTURES[i.kind]! }] : [])))
</script>

<template>
  <div class="space-y-12">
    <template v-if="main && kind">
      <div class="space-y-6">
        <FigureRow>
          <KeyFigure :value="kind.figure">{{ kind.meaning }}</KeyFigure>
          <KeyFigure :value="tilts.map(t => `${t}°`).join(' or ')">{{ tilts.length > 1 ? 'tilt, two possible faults' : 'tilt from flat' }}</KeyFigure>
          <KeyFigure v-if="mw" :value="mw">moment magnitude, Mw</KeyFigure>
        </FigureRow>
        <p v-if="differ" class="t-body flex gap-3">
          <ArrowLeftRight class="mt-0.5 size-5 shrink-0 text-warm" aria-hidden="true" />
          <span>{{ differ }}</span>
        </p>
      </div>
      <MovementPicture :planes="main.planes" />
    </template>
    <MissingNote v-else>{{ detail.incomplete ? 'Fault solution unavailable' : noSolution(detail.quake.mag, now - Date.parse(detail.quake.time)) }}</MissingNote>
    <div>
      <FoldOut v-if="differ" title="Compare the two solutions">
        <Comparison :focal="detail.focal!" :tensor="detail.tensor!" />
      </FoldOut>
      <FoldOut v-if="main" title="Technical numbers">
        <TechnicalNumbers :main="main" :compared="!!differ" :headline-depth="detail.quake.depth" />
      </FoldOut>
      <FoldOut v-if="pictures.length" title="BMKG’s pictures">
        <div class="grid gap-6 sm:grid-cols-2">
          <BmkgImage v-for="picture in pictures" :key="picture.url" :src="picture.url" :alt="picture.caption" :caption="picture.caption" ratio="1 / 1" />
        </div>
      </FoldOut>
      <SourceList :sources="[{ what: 'Fault solution', from: 'BMKG' }, { what: 'Drawings', from: 'simplified, not to scale' }]" />
    </div>
  </div>
</template>
