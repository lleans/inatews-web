<script setup lang="ts">
/* Station by station as text, and whose recordings they are. */
import type { Seismographs } from '~/types/api'
import { computed } from 'vue'
import { stationCode } from '~/lib/stationHistory'
import { after, ISC } from '~/lib/stationList'
import EstimateMark from '~/components/EstimateMark.vue'
import FoldOut from '../parts/FoldOut.vue'
import SourceList from '../parts/SourceList.vue'
import type { Row } from './useSeismograms'
import { distance } from './words'

const { rows, without, networks, rolling } = defineProps<{ rows: Row[], without: Row[], networks: Seismographs['networks'], rolling: boolean }>()

const WAVES = [{ key: 'p', label: 'P' }, { key: 's', label: 'S' }] as const
/** Each network asks to be credited, some by DOI. */
const sources = computed(() => [
  { what: 'Recordings', from: 'EarthScope', url: 'https://service.earthscope.org' },
  ...Object.entries(networks).filter(([code]) => rows.some(r => r.code.startsWith(`${code}.`))).map(([code, { name, doi }]) => (
    { what: `Network ${code}`, from: name, url: doi ? `https://doi.org/${doi}` : `https://www.fdsn.org/networks/detail/${code}/` })),
  ...(without.some(r => stationCode(r.code)) ? [ISC] : []),
])
</script>

<template>
  <div>
    <FoldOut title="Station details">
      <table v-if="rows.length" class="w-full border-collapse text-left [&_td]:py-2 [&_td]:pl-3 [&_td]:align-top [&_th]:py-2 [&_th]:align-top [&_th]:font-normal">
        <thead>
          <tr>
            <th scope="col">Station, filter</th>
            <th scope="col" class="pl-3">Arrivals</th>
            <th scope="col" class="pl-3">Signal</th>
          </tr>
        </thead>
        <tbody class="text-foreground">
          <tr v-for="row in rows" :key="row.code">
            <th scope="row">
              {{ row.place }}
              <span class="t-caption block">{{ row.code }} · <span class="whitespace-nowrap">{{ distance(row.km) }}</span> · <span class="whitespace-nowrap">{{ row.band }}</span></span>
            </th>
            <td class="whitespace-nowrap font-light tabular-nums">
              <template v-if="rolling">—</template>
              <template v-else><span v-for="wave in WAVES" :key="wave.key" class="block">{{ wave.label }} <EstimateMark repeated /> {{ after(row.travel[wave.key] * 1000, 0) }}</span></template>
            </td>
            <td>{{ row.words || 'Live' }}</td>
          </tr>
        </tbody>
      </table>
    </FoldOut>
    <SourceList :sources="sources" />
  </div>
</template>
