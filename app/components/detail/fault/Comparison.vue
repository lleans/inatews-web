<script setup lang="ts">
/* BMKG's two solutions side by side. The symbols only when the planes differ: otherwise they match. */
import type { Focal, MomentTensor, NodalPlane } from '~/types/api'
import { computed } from 'vue'
import { movementKind } from '~/lib/fault'
import { degrees, differences, KINDS, matched } from '~/lib/faultText'
import Beachball from './Beachball.vue'

const { focal, tensor } = defineProps<{ focal: Focal, tensor: MomentTensor }>()

const angles = (p: NodalPlane) => `${degrees(p.strike)} / ${degrees(p.dip)} / ${degrees(p.rake)}`
const column = (label: string, file: Focal, planes: [NodalPlane, NodalPlane]) => ({
  label,
  planes,
  cells: [
    KINDS[movementKind(planes)].name,
    angles(planes[0]),
    angles(planes[1]),
    file.mw?.toFixed(1) ?? 'not given',
    file.depth === null ? 'not given' : `${Math.round(file.depth)} km`,
  ],
})

const ROWS = ['Movement', 'Fault 1', 'Fault 2', 'Mw', 'Depth']
const split = computed(() => differences(focal, tensor).includes('the fault planes'))
const columns = computed(() => [
  column('Analysis file', tensor, [tensor.np1, tensor.np2]),
  column('Alert file', focal, matched(tensor, focal)),
])
</script>

<template>
  <div v-if="split" class="flex justify-center gap-6 pb-4">
    <figure v-for="one in columns" :key="one.label" class="flex flex-col items-center gap-2">
      <Beachball :planes="one.planes" :label="`${one.label}: ${KINDS[movementKind(one.planes)].name} movement`" />
      <figcaption>{{ one.label }}</figcaption>
    </figure>
  </div>
  <table class="w-full text-left">
    <thead>
      <tr>
        <td />
        <th v-for="one in columns" :key="one.label" class="pb-2 font-medium" scope="col">{{ one.label }}</th>
      </tr>
    </thead>
    <tbody class="text-foreground">
      <tr v-for="(row, i) in ROWS" :key="row" class="h-14 border-t border-border">
        <th class="pr-3 font-normal text-muted-foreground" scope="row">{{ row }}</th>
        <td v-for="one in columns" :key="one.label" class="pr-2 tabular-nums">{{ one.cells[i] }}</td>
      </tr>
    </tbody>
  </table>
  <p>Angles: strike / dip / rake.</p>
</template>
