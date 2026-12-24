<script setup lang="ts">
/* What the gauges measured, highest first. Choosing one shows where it stands, and its recording, where there is one.
   BMKG gives a gauge's name, place, height and time, and nothing more. */
import type { TsunamiGauge } from '~/types/api'
import { AudioWaveform } from '@lucide/vue'
import { computed, ref } from 'vue'
import PlaceLink from '~/components/PlaceLink.vue'
import { Button } from '~/components/ui/button'
import { byTab } from '~/lib/focus'
import { wibClock } from '~/lib/format'
import { gaugeKey } from '~/lib/tsunami/events'
import { openGaugeAt } from '~/lib/tsunami/gauges'
import { waterFill } from '~/lib/tsunami/water'
import { gaugeName } from '~/lib/tsunami/words'

const { gauges, reported, chosen } = defineProps<{ gauges: TsunamiGauge[], reported: Set<string>, chosen: string | null }>()
const emit = defineEmits<{ choose: [key: string] }>()
/** Here or on the map. */
const pointed = defineModel<string | null>('pointed', { required: true })
function leave(key: string) {
  if (pointed.value === key) pointed.value = null
}

const all = ref(false)
const rows = computed(() => (all.value ? gauges : gauges.slice(0, 5)).map(g => ({ ...g, key: gaugeKey(g), title: gaugeName(g.name), open: openGaugeAt(g) })))
const highest = computed(() => gauges[0]?.height || 1)
</script>

<template>
  <div>
    <ul class="-mx-3">
      <li
        v-for="gauge in rows" :key="gauge.key" class="rounded-xl transition-colors duration-300" :class="chosen === gauge.key ? 'bg-foreground/12' : pointed === gauge.key && 'bg-foreground/6'"
        @pointerenter="pointed = gauge.key" @pointerleave="leave(gauge.key)"
      >
        <button
          type="button" class="group flex min-h-14 w-full items-center gap-4 rounded-xl px-3 py-1.5 text-left transition-opacity duration-300"
          :class="!reported.has(gauge.key) && 'opacity-40'" :aria-pressed="chosen === gauge.key"
          :aria-label="`${gauge.title}, ${gauge.height.toFixed(2)} metres${gauge.at ? `, ${wibClock(gauge.at)} WIB` : ''}. ${gauge.open ? 'Show its place and recording' : 'Show its place'}`" @click="emit('choose', gauge.key)"
          @focus="byTab() && (pointed = gauge.key)" @blur="leave(gauge.key)"
        >
          <span class="w-36 min-w-0 shrink-0 lg:w-48">
            <span class="t-body line-clamp-2 leading-snug group-aria-pressed:font-semibold" lang="id">{{ gauge.title }}</span>
            <span class="t-caption flex flex-wrap items-center gap-x-2">
              <span v-if="gauge.at" class="tabular-nums">{{ wibClock(gauge.at) }} WIB</span>
              <span v-if="gauge.open" class="flex items-center gap-1 transition-colors group-hover:text-foreground group-aria-pressed:text-foreground"><AudioWaveform class="size-3.5" />Recording</span>
            </span>
          </span>
          <span class="h-2 min-w-0 flex-1" aria-hidden="true"><i class="block h-full rounded-r-[4px]" :style="{ width: `${(gauge.height / highest) * 100}%`, background: waterFill(1) }" /></span>
          <span class="t-body w-14 text-right font-semibold tabular-nums">{{ gauge.height.toFixed(2) }} m</span>
        </button>
        <PlaceLink v-if="chosen === gauge.key" :at="gauge.open ?? gauge" class="mx-3 mb-3 mt-1" />
      </li>
    </ul>
    <Button v-if="gauges.length > 5" variant="outline" class="mt-3" :aria-expanded="all" @click="all = !all">{{ all ? 'Show five' : `Show all ${gauges.length}` }}</Button>
  </div>
</template>
