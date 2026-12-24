<script setup lang="ts">
/* The hardest-shaken instruments. */
import type { StationShaking } from '~/types/api'
import { ChevronRight } from '@lucide/vue'
import { computed } from 'vue'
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
      <button
        type="button" class="-mx-3 grid min-h-14 w-[calc(100%+1.5rem)] grid-cols-[5.5rem_minmax(0,1fr)_1rem] items-center gap-4 rounded-xl px-3 py-3 text-left transition-colors"
        :class="active === station.code && 'bg-foreground/5'"
        @pointerenter="active = station.code" @pointerleave="active = null" @focus="active = station.code" @blur="active = null" @click="openStation(station.code)"
      >
      <span>
        <span class="t-body block font-semibold tabular-nums">{{ formatGal(gal) }} gal</span>
        <span class="mt-1.5 block h-1.5 rounded-full bg-foreground/12" aria-hidden="true"><i class="block h-full rounded-full" :class="bar" :style="{ width: `${Math.max(4, share * 100)}%` }" /></span>
      </span>
      <span class="min-w-0">
        <span class="t-body block truncate" lang="id">{{ station.name }}</span>
        <span class="t-caption block">{{ about }}</span>
      </span>
      <Tip text="Place and past shaking"><span><ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" /></span></Tip>
      </button>
    </li>
  </ol>
</template>
