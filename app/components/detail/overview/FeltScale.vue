<script setup lang="ts">
/* Where it was felt, on the intensity scale. A tap on a level says what it feels like. */
import type { QuakeDetail } from '~/types/api'
import { computed, ref } from 'vue'
import TabSection from '~/components/detail/parts/TabSection.vue'
import { Button } from '~/components/ui/button'
import { mmiLabel, mmiMeaning, mmiTone } from '~/lib/shaking'

const { detail } = defineProps<{ detail: QuakeDetail }>()

const FIRST = 3 // levels, and places in each
const LEVELS = 10
const FILL = { hot: 'bg-hot', warm: 'bg-warm', low: 'bg-foreground/70', none: 'bg-muted-foreground' }

const all = ref(false)
const open = ref<number | null>(null)
const rows = computed(() => (all.value ? detail.felt : detail.felt.slice(0, FIRST)))
</script>

<template>
  <TabSection v-if="detail.felt.length" title="Felt" to="shaking">
    <template #info>MMI: I (not felt) to X (extreme).</template>
    <ul>
      <li v-for="(row, i) in rows" :key="`${row.lo}-${row.hi}`">
        <button type="button" class="-mx-3 grid w-[calc(100%+1.5rem)] min-h-14 grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-4 rounded-xl px-3 py-3 text-left transition-colors hover:bg-foreground/5" :aria-expanded="open === i" @click="open = open === i ? null : i">
          <span>
            <span class="t-body block font-semibold"><span class="sr-only">MMI </span>{{ mmiLabel(row.lo, row.hi) }}</span>
            <span class="mt-1.5 flex gap-0.5" aria-hidden="true">
              <i v-for="n in LEVELS" :key="n" class="h-1.5 flex-1 rounded-full" :class="n <= row.hi ? FILL[mmiTone(row.hi)] : 'bg-foreground/12'" />
            </span>
          </span>
          <span class="min-w-0">
            <span class="t-body block"><span lang="id">{{ (open === i ? row.places : row.places.slice(0, FIRST)).join(', ') }}</span><span v-if="open !== i && row.places.length > FIRST" class="ml-2 whitespace-nowrap font-semibold">+{{ row.places.length - FIRST }}<span class="sr-only"> more places</span></span></span>
            <span v-if="open === i" class="t-caption mt-1 block">{{ row.lo === row.hi ? '' : 'Up to: ' }}{{ mmiMeaning(row.hi) }}</span>
          </span>
        </button>
      </li>
    </ul>
    <Button v-if="detail.felt.length > rows.length" variant="outline" class="mt-4" @click="all = true">Show all {{ detail.felt.length }}</Button>
  </TabSection>
  <TabSection v-else title="Felt" to="shaking"><p class="t-body" lang="id">{{ detail.quake.felt }}</p></TabSection>
</template>
