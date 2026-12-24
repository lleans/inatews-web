<script setup lang="ts">
/* The movement, drawn: cut through the ground and, when it slid sideways, seen from above; beside them
   the experts' symbol. */
import type { NodalPlane } from '~/types/api'
import { computed } from 'vue'
import TabSection from '~/components/detail/parts/TabSection.vue'
import { movementKind } from '~/lib/fault'
import { degrees, KINDS } from '~/lib/faultText'
import Beachball from './Beachball.vue'
import Playable from './Playable.vue'
import SideView from './SideView.vue'
import TopView from './TopView.vue'

const { planes } = defineProps<{ planes: [NodalPlane, NodalPlane] }>()

const plane = computed(() => planes[0])
const kind = computed(() => movementKind(planes))
const rake = computed(() => (plane.value.rake * Math.PI) / 180)
const side = computed(() => kind.value !== 'strike')
const top = computed(() => kind.value !== 'thrust' && kind.value !== 'normal')
const label = computed(() => `Beachball symbol, ${KINDS[kind.value].name} movement. ${planes
  .map((p, i) => `Fault ${i + 1}, ${i ? 'dashed' : 'solid'} line: strike ${degrees(p.strike)}, dip ${degrees(p.dip)}, rake ${degrees(p.rake)}.`)
  .join(' ')}`)
</script>

<template>
  <TabSection title="How it moved">
    <template #info>
      <template v-if="side">Side: a cut through the ground. </template>
      <template v-if="top">Above: a map, north up. </template>
      Arrows: how each part moved.
      Round symbol: grey pushed outward, blank pulled inward.
      Lines 1 and 2 are the two possible faults.
    </template>
    <div class="flex flex-wrap items-end justify-center gap-x-6 gap-y-8">
      <Playable v-if="side" caption="From the side"><SideView :up="Math.sin(rake) > 0" :dip="plane.dip" /></Playable>
      <Playable v-if="top" caption="From above"><TopView :strike="plane.strike" :left="Math.cos(rake) > 0" /></Playable>
      <figure>
        <Beachball :planes="planes" :label="label" />
        <figcaption class="t-caption mt-2 text-center">Experts’ symbol</figcaption>
      </figure>
    </div>
  </TabSection>
</template>
