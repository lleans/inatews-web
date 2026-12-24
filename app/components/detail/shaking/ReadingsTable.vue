<script setup lang="ts">
import type { StationShaking } from '~/types/api'
import { computed, ref } from 'vue'
import { formatGal, mmiLabel, peakGal } from '~/lib/shaking'
import { COLUMNS, nextSort, sortReadings, type Sort } from '~/lib/shakingChart'

const { shaking } = defineProps<{ shaking: StationShaking[] }>()

const sort = ref<Sort>({ key: 'peak', ascending: false })
const rows = computed(() => sortReadings(shaking, sort.value))
const direction = computed(() => (sort.value.ascending ? 'ascending' : 'descending'))
const cells = (s: StationShaking) => [
  s.km === null ? '—' : s.km.toFixed(0), s.mmi ? mmiLabel(s.mmi) : '—',
  formatGal(peakGal(s)), formatGal(s.pgaEw), formatGal(s.pgaNs), formatGal(s.pgaUd), s.site ?? '—',
]
</script>

<template>
  <div class="overflow-x-auto" tabindex="0" role="region" aria-label="All station readings">
    <table class="w-full border-collapse text-foreground">
      <thead>
        <tr class="text-muted-foreground">
          <th
            v-for="(column, i) in COLUMNS" :key="column.key" scope="col" class="p-0 font-medium"
            :class="i ? 'text-right' : 'sticky left-0 bg-card text-left'" :aria-sort="sort.key === column.key ? direction : 'none'"
          >
            <button
              type="button" class="inline-flex h-11 min-w-9 items-center whitespace-nowrap px-1.5 -outline-offset-2 hover:text-foreground lg:h-8"
              :class="[i ? 'justify-end' : 'pl-0', sort.key === column.key && 'text-foreground']" @click="sort = nextSort(sort, column.key)"
            >
              {{ column.label }}<span class="w-3" aria-hidden="true">{{ sort.key === column.key ? (sort.ascending ? '↑' : '↓') : '' }}</span>
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="station in rows" :key="station.code" class="border-t border-border">
          <th scope="row" class="sticky left-0 w-36 min-w-36 bg-card py-1.5 pr-2 text-left font-normal">
            <span lang="id" class="block break-words">{{ station.name }}</span>
            <span class="block text-muted-foreground">{{ station.code }}</span>
          </th>
          <td v-for="(value, i) in cells(station)" :key="i" class="whitespace-nowrap px-1.5 py-1.5 text-right font-mono">{{ value }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
