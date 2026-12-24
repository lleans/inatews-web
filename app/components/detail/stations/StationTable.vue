<script setup lang="ts">
/* Stations and when the two waves got there. Pointing at a row points at its pin on the map. */
import { ChevronRight } from '@lucide/vue'
import { useStationHistory } from '~/composables/useStationHistory'
import EstimateMark from '~/components/EstimateMark.vue'
import FirstMark from './FirstMark.vue'
import type { StationRow } from '~/lib/arrivals'
import { wibSeconds } from '~/lib/format'
import { after, formatKm, shortName } from '~/lib/stationList'
import Tip from '~/components/Tip.vue'

const { openStation } = useStationHistory()
defineProps<{ rows: StationRow[], origin: number, first: StationRow }>()
const active = defineModel<string | null>('active', { required: true })

const WAVES = [{ key: 'p', label: 'First wave' }, { key: 's', label: 'Strong wave' }] as const
</script>

<template>
  <table class="w-full border-collapse" aria-label="Stations and when the waves reached them">
    <thead>
      <tr class="t-caption text-left">
        <th scope="col" class="pb-2 font-normal"><span class="sr-only">Station</span></th>
        <th v-for="wave in WAVES" :key="wave.key" scope="col" class="w-24 pb-2 pl-3 font-normal lg:w-32">{{ wave.label }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="row in rows" :key="row.code" class="transition-colors" :class="active === row.code && 'bg-foreground/5'" @mouseenter="active = row.code" @mouseleave="active = null">
        <th scope="row" class="max-w-0 rounded-l-xl text-left font-normal">
          <button
            type="button" class="flex min-h-14 w-full items-center text-left -outline-offset-2"
            @focus="active = row.code" @blur="active = null" @click="openStation(row.code)"
          >
            <span class="flex min-w-0 flex-col gap-x-2 lg:flex-row lg:items-baseline">
              <span class="flex min-w-0 items-center gap-2">
                <FirstMark v-if="row.code === first.code" :recorded="first.pSeen" />
                <span lang="id" class="t-body truncate" :class="row.code === first.code && 'font-semibold text-first'" :title="`${row.name} (${row.code})`">{{ shortName(row) }}</span>
              </span>
              <span class="t-caption shrink-0">{{ formatKm(row.km) }}{{ row.code === first.code ? ', first' : '' }}</span>
            </span>
            <Tip text="Place and past shaking"><span class="ml-1 shrink-0"><ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" /></span></Tip>
          </button>
        </th>
        <td v-for="{ key } in WAVES" :key="key" class="whitespace-nowrap pl-3 tabular-nums last:rounded-r-xl">
          <span class="t-body block" :class="row[`${key}Seen`] ? 'font-semibold' : 'font-light'"><EstimateMark v-if="!row[`${key}Seen`]" repeated />{{ wibSeconds(row[key]) }}</span>
          <span class="t-caption">{{ after(row[key], origin) }}</span>
        </td>
      </tr>
    </tbody>
  </table>
</template>
