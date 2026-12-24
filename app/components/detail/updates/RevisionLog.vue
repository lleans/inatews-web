<script setup lang="ts">
/* Every line of BMKG's file, untouched. */
import type { Revision } from '~/types/api'
import FoldOut from '~/components/detail/parts/FoldOut.vue'
import { wibSeconds, wibShort } from '~/lib/format'

defineProps<{ rows: Revision[] }>()

const HEADS = ['Calculated (WIB)', 'Minutes after', 'Status', 'Mag', 'Type', 'Mag stations', 'Depth km', 'Readings', 'Lat', 'Lon']
const cells = (r: Revision) => [
  `${wibShort(r.at).split(',')[0]} ${wibSeconds(r.at)}`, r.minutesAfter, r.manual ? 'M' : 'A',
  r.mag, r.magType, r.magCount, r.depth, r.phases, r.lat, r.lon,
].map(v => v ?? '—')
</script>

<template>
  <FoldOut :title="rows.length === 1 ? 'BMKG’s log, one line' : `BMKG’s log, ${rows.length} lines`">
    <div class="max-h-80 overflow-auto" tabindex="0" role="region" aria-label="Revision table">
      <table class="w-full whitespace-nowrap text-right tabular-nums text-foreground">
        <thead class="sticky top-0 bg-card">
          <tr><th v-for="head in HEADS" :key="head" scope="col" class="border-b border-border px-2 py-1.5 font-medium text-muted-foreground first:text-left">{{ head }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in rows" :key="i" class="border-b border-border last:border-0">
            <td v-for="(value, j) in cells(row)" :key="j" class="px-2 py-1 first:text-left">{{ value }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </FoldOut>
</template>
