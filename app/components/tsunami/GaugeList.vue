<script setup lang="ts">
/* What the gauges measured, highest first. Choosing one shows where it stands, and its recording, where there is one.
   BMKG gives a gauge's name, place, height and time, and nothing more. */
import type { OpenGauge, TsunamiGauge } from '~/types/api'
import { AudioWaveform } from '@lucide/vue'
import { computed, ref } from 'vue'
import ListRow from '~/components/ListRow.vue'
import PlaceLink from '~/components/PlaceLink.vue'
import { Button } from '~/components/ui/button'
import { byTab } from '~/lib/focus'
import { wibClock } from '~/lib/format'
import { gaugeKey } from '~/lib/tsunami/events'
import { openGaugeAt } from '~/lib/tsunami/gauges'
import { waterFill } from '~/lib/tsunami/water'
import { gaugeName } from '~/lib/tsunami/words'

const { gauges, open, reported, chosen } = defineProps<{ gauges: TsunamiGauge[], open?: OpenGauge[], reported: Set<string>, chosen: string | null }>()
const emit = defineEmits<{ choose: [key: string] }>()
/** Here or on the map. */
const pointed = defineModel<string | null>('pointed', { required: true })
function leave(key: string) {
  if (pointed.value === key) pointed.value = null
}

const all = ref(false)
const rows = computed(() => (all.value ? gauges : gauges.slice(0, 5)).map(g => ({ ...g, key: gaugeKey(g), title: gaugeName(g.name), open: openGaugeAt(g, open) })))
const highest = computed(() => gauges[0]?.height || 1)
</script>

<template>
  <div>
    <ul>
      <li v-for="gauge in rows" :key="gauge.key" @pointerenter="pointed = gauge.key" @pointerleave="leave(gauge.key)">
        <ListRow
          :chosen="chosen === gauge.key" :pointed="pointed === gauge.key" class="transition-opacity duration-300" :class="!reported.has(gauge.key) && 'opacity-40'"
          :aria-label="`${gauge.title}, ${gauge.height.toFixed(2)} metres${gauge.at ? `, ${wibClock(gauge.at)} WIB` : ''}. ${gauge.open ? 'Show its place and recording' : 'Show its place'}`" @click="emit('choose', gauge.key)"
          @focus="byTab() && (pointed = gauge.key)" @blur="leave(gauge.key)"
        >
          <template #title><span class="line-clamp-2 leading-snug" lang="id">{{ gauge.title }}</span></template>
          <template #description>
            <span class="flex flex-wrap items-center gap-x-2">
              <span v-if="gauge.at" class="tabular-nums">{{ wibClock(gauge.at) }} WIB</span>
              <span v-if="gauge.open" class="flex items-center gap-1 transition-colors group-hover:text-foreground" :class="chosen === gauge.key && 'text-foreground'"><AudioWaveform class="size-3.5" />Recording</span>
            </span>
          </template>
          <template #middle><i class="block h-2 rounded-r-[4px]" :style="{ width: `${(gauge.height / highest) * 100}%`, background: waterFill(1) }" aria-hidden="true" /></template>
          <template #end><span class="block min-w-14 whitespace-nowrap">{{ gauge.height.toFixed(2) }} m</span></template>
          <template v-if="chosen === gauge.key" #footer><PlaceLink :at="gauge.open ?? gauge" /></template>
        </ListRow>
      </li>
    </ul>
    <Button v-if="gauges.length > 5" variant="outline" class="mt-3" :aria-expanded="all" @click="all = !all">{{ all ? 'Show five' : `Show all ${gauges.length}` }}</Button>
  </div>
</template>
