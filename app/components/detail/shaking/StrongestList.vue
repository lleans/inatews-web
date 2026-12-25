<script setup lang="ts">
/* The hardest-shaken instruments. */
import type { StationShaking } from '~/types/api'
import { ChevronRight } from '@lucide/vue'
import { computed } from 'vue'
import ListRow from '~/components/ListRow.vue'
import { useStationHistory } from '~/composables/useStationHistory'
import { formatGal, mmiLabel, mmiTone, peakGal } from '~/lib/shaking'
import Tip from '~/components/Tip.vue'

const { openStation } = useStationHistory()
const { shaking, limit = 5 } = defineProps<{ shaking: StationShaking[], limit?: number }>()
const active = defineModel<string | null>('active', { required: true })

const BAR = { hot: 'bg-hot', warm: 'bg-warm', low: 'bg-foreground/70', none: 'bg-muted-foreground' }
const rows = computed(() => {
  const top = shaking.slice(0, limit)
  const max = Math.max(...top.map(s => peakGal(s) ?? 0)) || 1
  return top.map(station => ({
    station,
    gal: peakGal(station),
    share: (peakGal(station) ?? 0) / max,
    bar: BAR[mmiTone(station.mmi ?? 0)],
    about: [station.km !== null && `${Math.round(station.km)} km`, station.mmi && `MMI ${mmiLabel(station.mmi)}`].filter(Boolean).join(' · '),
  }))
})
</script>

<template>
  <ol>
    <li v-for="{ station, gal, share, bar, about } in rows" :key="station.code">
      <ListRow
        roomy :pointed="active === station.code"
        @pointerenter="active = station.code" @pointerleave="active = null" @focus="active = station.code" @blur="active = null" @click="openStation(station.code)"
      >
        <template #lead>
          <span class="block w-22">
            <span class="t-body block font-semibold tabular-nums">{{ formatGal(gal) }} gal</span>
            <span class="mt-1.5 block h-1.5 rounded-full bg-foreground/12" aria-hidden="true"><i class="block h-full rounded-full" :class="bar" :style="{ width: `${Math.max(4, share * 100)}%` }" /></span>
          </span>
        </template>
        <template #title><span class="block truncate" lang="id">{{ station.name }}</span></template>
        <template #description>{{ about }}</template>
        <template #end><Tip text="Place and past shaking"><span><ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" /></span></Tip></template>
      </ListRow>
    </li>
  </ol>
</template>
