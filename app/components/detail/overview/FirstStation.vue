<script setup lang="ts">
/* The station the first wave reached first, and a recording. The stations GFZ times do not share their
   recordings (403 on 2026-12-23), so the trace is from the nearest one that does, and names it. */
import type { QuakeDetail } from '~/types/api'
import { useIntersectionObserver } from '@vueuse/core'
import { defineAsyncComponent, ref, useTemplateRef } from 'vue'
import FigureRow from '~/components/detail/parts/FigureRow.vue'
import KeyFigure from '~/components/detail/parts/KeyFigure.vue'
import TabSection from '~/components/detail/parts/TabSection.vue'
import { useFirstStation } from '~/components/detail/stations/useFirstStation'
import { mmiLabel } from '~/lib/shaking'
import { after, formatKm, shortName } from '~/lib/stationList'

const Seismograph = defineAsyncComponent(() => import('./Seismograph.vue'))
const { detail } = defineProps<{ detail: QuakeDetail }>()

const { stations, first } = useFirstStation(() => detail)

const visible = ref(false)
const wanted = ref(false)
/** No recording came: the strip folds away. */
const none = ref(false)
useIntersectionObserver(useTemplateRef('strip'), (seen) => {
  visible.value = seen.at(-1)!.isIntersecting
  wanted.value ||= visible.value
})
</script>

<template>
  <div>
    <TabSection v-if="!stations || stations.length" title="First station" to="stations">
      <!-- room for a name of two lines, so nothing below it moves when it comes; OverviewTab keeps the height of all this -->
      <div class="min-h-20 lg:min-h-23">
        <FigureRow v-if="first" class="appear">
          <KeyFigure :value="shortName(first)" name lang="id" class="text-first">{{ first.pSeen ? 'first station' : 'expected first' }}, {{ formatKm(first.km) }}</KeyFigure>
          <KeyFigure :value="after(first.p, Date.parse(detail.quake.time))" :estimate="!first.pSeen">after the quake</KeyFigure>
          <KeyFigure v-if="first.mmi" :value="mmiLabel(first.mmi)">MMI there</KeyFigure>
        </FigureRow>
      </div>
    </TabSection>
    <!-- the height of a trace, so nothing below it moves -->
    <div ref="strip" class="grid transition-[grid-template-rows,opacity] duration-300" :class="none ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]'">
      <div class="min-h-0 overflow-hidden">
        <div class="min-h-60 pt-4"><Seismograph v-if="wanted && !none" :quake="detail.quake" :paused="!visible" @none="none = true" /></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.appear { animation: appear 0.3s; }
@keyframes appear { from { opacity: 0; } }
</style>
