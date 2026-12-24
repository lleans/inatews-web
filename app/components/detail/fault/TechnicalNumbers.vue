<script setup lang="ts">
import { computed } from 'vue'
import EstimateMark from '~/components/EstimateMark.vue'
import { degrees, formatMoment, planeWords, power, type Solution } from '~/lib/faultText'

/** `compared`: the two files differ, so their planes are listed side by side above. */
const { main, compared, headlineDepth } = defineProps<{ main: Solution, compared: boolean, headlineDepth: number | null }>()

const PARTS = ['mrr', 'mtt', 'mpp', 'mrt', 'mrp', 'mtp'] as const
const facts = computed(() => {
  const depth = main.depth === null ? null : Math.round(main.depth)
  return [
    { name: 'Seismic moment', value: main.moment === null ? null : formatMoment(main.moment), ours: true },
    // the header already has the depth, unless this fit found another
    { name: 'Depth in this fit', value: depth === null || compared || depth === Math.round(headlineDepth ?? NaN) ? null : `${depth} km`, ours: false },
    { name: 'Stations used', value: main.stations === null ? null : String(main.stations), ours: false },
  ].filter(fact => fact.value !== null)
})
</script>

<template>
  <table v-if="!compared" class="w-full text-foreground">
    <caption class="sr-only">The two possible faults</caption>
    <thead class="text-muted-foreground">
      <tr>
        <th class="pb-2 text-left font-medium" scope="col">Fault</th>
        <th v-for="head in ['Strike', 'Dip', 'Rake']" :key="head" class="w-16 pb-2 text-right font-medium" scope="col">{{ head }}</th>
      </tr>
    </thead>
    <tbody v-for="(plane, i) in main.planes" :key="i" class="border-t border-border">
      <tr>
        <th class="whitespace-nowrap pt-3 text-left font-medium" scope="row">
          <i class="mr-2 inline-block w-5 border-t-2 border-foreground align-middle" :class="i ? 'border-dashed' : ''" aria-hidden="true" />{{ i + 1 }}<span class="sr-only">, {{ i ? 'dashed' : 'solid' }} line</span>
        </th>
        <td v-for="(angle, j) in [plane.strike, plane.dip, plane.rake]" :key="j" class="pt-3 text-right tabular-nums">{{ degrees(angle) }}</td>
      </tr>
      <tr>
        <td colspan="4" class="pb-3 pt-1 text-muted-foreground">{{ planeWords(plane) }}</td>
      </tr>
    </tbody>
  </table>
  <dl>
    <div v-for="fact in facts" :key="fact.name" class="flex min-h-14 items-center justify-between gap-4 border-t border-border">
      <dt>{{ fact.name }}</dt>
      <dd class="text-foreground tabular-nums" :class="fact.ours && 'font-light'"><EstimateMark v-if="fact.ours" why="Our calculation from BMKG’s tensor." class="mr-1" />{{ fact.value }}</dd>
    </div>
  </dl>
  <div v-if="main.tensor">
    <h4 class="mb-2">Moment tensor, × {{ power(main.tensor.exponent) }} N·m (r up, t south, p east)</h4>
    <dl class="grid grid-cols-3 gap-x-4 gap-y-2 text-foreground">
      <div v-for="part in PARTS" :key="part" class="flex gap-2">
        <dt class="text-muted-foreground">M{{ part.slice(1) }}</dt>
        <dd class="tabular-nums">{{ main.tensor[part] }}</dd>
      </div>
    </dl>
  </div>
  <p>Strike: direction. Dip: tilt. Rake: slip.</p>
</template>
