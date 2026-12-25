<script setup lang="ts">
/* Where it was felt, on the intensity scale. A tap on a level says what it feels like. */
import type { QuakeDetail } from '~/types/api'
import { computed, ref } from 'vue'
import TabSection from '~/components/detail/parts/TabSection.vue'
import ListRow from '~/components/ListRow.vue'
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
        <ListRow roomy :aria-expanded="open === i" @click="open = open === i ? null : i">
          <template #lead>
            <span class="block w-22">
              <span class="t-body block font-semibold"><span class="sr-only">MMI </span>{{ mmiLabel(row.lo, row.hi) }}</span>
              <span class="mt-1.5 flex gap-0.5" aria-hidden="true">
                <i v-for="n in LEVELS" :key="n" class="h-1.5 flex-1 rounded-full" :class="n <= row.hi ? FILL[mmiTone(row.hi)] : 'bg-foreground/12'" />
              </span>
            </span>
          </template>
          <template #title><span lang="id">{{ (open === i ? row.places : row.places.slice(0, FIRST)).join(', ') }}</span><span v-if="open !== i && row.places.length > FIRST" class="ml-2 whitespace-nowrap font-semibold">+{{ row.places.length - FIRST }}<span class="sr-only"> more places</span></span></template>
          <template v-if="open === i" #description><span class="mt-1 block">{{ row.lo === row.hi ? '' : 'Up to: ' }}{{ mmiMeaning(row.hi) }}</span></template>
        </ListRow>
      </li>
    </ul>
    <Button v-if="detail.felt.length > rows.length" variant="outline" class="mt-4" @click="all = true">Show all {{ detail.felt.length }}</Button>
  </TabSection>
  <TabSection v-else title="Felt" to="shaking"><p class="t-body" lang="id">{{ detail.quake.felt }}</p></TabSection>
</template>
