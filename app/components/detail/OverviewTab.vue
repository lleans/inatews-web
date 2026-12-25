<script setup lang="ts">
/* What happened, should I care, and the best picture from each of the other tabs. */
import type { QuakeDetail } from '~/types/api'
import { computed, defineAsyncComponent, h, ref } from 'vue'
import { useActiveWarning } from '~/components/tsunami/useTsunamis'
import { useMinute } from '~/composables/useNow'
import { solutions } from '~/lib/faultText'
import { instructions, nearby } from '~/lib/overview'
import { mmiLabel, mmiWord } from '~/lib/shaking'
import { warningState } from '~/lib/tsunami/state'
import AdviceLine from './overview/AdviceLine.vue'
import ChangeLine from './overview/ChangeLine.vue'
import FeltScale from './overview/FeltScale.vue'
import Movement from './overview/Movement.vue'
import PublishedFiles from './overview/PublishedFiles.vue'
import TsunamiBlock from './overview/TsunamiBlock.vue'
import FigureRow from './parts/FigureRow.vue'
import KeyFigure from './parts/KeyFigure.vue'
import TabSection from './parts/TabSection.vue'
import StrongestList from './shaking/StrongestList.vue'

// fetched once the text is up: the rest of the tab is small, and would move what stands below it if it came later
const FirstStation = defineAsyncComponent({
  loader: () => import('./overview/FirstStation.vue'),
  suspensible: false, // the page's Suspense would leave the loading part out
  delay: 0,
  // its height, so nothing below it moves: the title, and 1 + 5 (wide: 5.75) + 15 rem for the gap, the figures and the trace
  loadingComponent: () => h('div', { class: 'h-[calc(22.5px+21rem)] lg:h-[calc(22.5px+21.75rem)]' }),
})

const { detail } = defineProps<{ detail: QuakeDetail }>()

const now = useMinute()
const warned = useActiveWarning(() => detail.quake)
const near = computed(() => nearby(detail))
const strongest = computed(() => detail.felt[0])
const advice = computed(() => ((warningState(detail.quake, now.value) ?? 'active') !== 'active' ? [] : instructions(detail.alerts))) // the old evacuation text outlives its warning
const planes = computed(() => solutions(detail)[0]?.planes)
const pointed = ref<string | null>(null)
</script>

<template>
  <div class="space-y-12">
    <div class="space-y-6">
      <TsunamiBlock v-if="warned || detail.quake.tsunami" :detail="detail" />
      <FigureRow v-if="strongest || near">
        <KeyFigure v-if="strongest" :value="mmiLabel(strongest.lo, strongest.hi)">strongest felt, {{ mmiWord(strongest.hi).toLowerCase() }}</KeyFigure>
        <KeyFigure v-if="near" :value="`${near.km} km`">{{ near.direction }} of <span lang="id">{{ near.place }}</span></KeyFigure>
      </FigureRow>
      <div class="space-y-3">
        <TsunamiBlock v-if="!detail.quake.tsunami" :detail="detail" own />
        <AdviceLine v-for="line in advice" :key="line.text" :line="line" />
      </div>
    </div>
    <FirstStation :detail="detail" />
    <FeltScale v-if="detail.quake.felt || detail.felt.length" :detail="detail" />
    <TabSection v-else-if="detail.shaking.length" title="Strongest readings" to="shaking">
      <StrongestList v-model:active="pointed" :shaking="detail.shaking" :limit="3" />
    </TabSection>
    <div v-if="planes || detail.revisions.length > 1" class="grid grid-cols-2 gap-8">
      <ChangeLine v-if="detail.revisions.length > 1" :revisions="detail.revisions" :time="detail.quake.time" :mag="detail.quake.mag" />
      <Movement v-if="planes" :planes="planes" />
    </div>
    <PublishedFiles :detail="detail" />
  </div>
</template>
