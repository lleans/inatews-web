<script setup lang="ts">
import type { Quake } from '~/types/api'
import { computed } from 'vue'
import Magnitude from '~/components/Magnitude.vue'
import { Button } from '~/components/ui/button'
import { useArrivals } from '~/composables/useArrivals'
import { useNow } from '~/composables/useNow'
import { LIST_PAGE } from '~/composables/useQuakeFilter'
import { depthBand, depthFill } from '~/lib/depth'
import { formatDepth, since, wibShort } from '~/lib/format'
import { placeLang, placeName } from '~/lib/places'
import { warningState } from '~/lib/tsunami/state'

const { quakes } = defineProps<{ quakes: Quake[] }>()
const limit = defineModel<number>('limit', { required: true })

const TSUNAMI = { active: 'Tsunami', ended: 'Tsunami ended', unknown: 'Tsunami, not closed' }
const now = useNow()
/** Redrawn every ten seconds, not every second. */
const tick = computed(() => Math.floor(now.value / 10e3) * 10e3)
/** The seconds are counted above the list only. After a week the date says more. */
function age(time: string) {
  const ms = tick.value - Date.parse(time)
  return ms < 90e3 ? 'just now' : ms > 7 * 86400e3 ? wibShort(time) : since(time, tick.value)
}
const { newcomer, revised } = useArrivals()
const rows = computed(() => quakes.slice(0, limit.value))
</script>

<template>
  <TransitionGroup tag="ol" name="row" class="relative px-2">
    <li v-for="quake in rows" :key="quake.id">
      <NuxtLink
        :to="`/quake/${quake.id}`"
        class="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-700 hover:bg-foreground/5 hover:duration-100 lg:px-3"
        :class="newcomer?.id === quake.id && 'bg-foreground/8'"
      >
        <Magnitude :mag="quake.mag" />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-medium" :lang="placeLang(quake)">{{ placeName(quake.place) }}</span>
          <span class="block truncate text-xs text-muted-foreground">
            <span v-if="revised[quake.id]" class="font-medium text-warm">{{ revised[quake.id] }}</span>
            <template v-else>{{ age(quake.time) }} · <i v-if="quake.depth !== null" class="mb-px inline-block size-2 rounded-full" :style="{ background: depthFill(depthBand(quake.depth)) }" aria-hidden="true" /> {{ formatDepth(quake.depth) }}</template>
          </span>
        </span>
        <span v-if="quake.tsunami" class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium" :class="warningState(quake, tick) === 'active' ? 'bg-hot-solid text-white' : 'border border-border'">{{ TSUNAMI[warningState(quake, tick)!] }}</span>
        <span v-else-if="quake.felt" class="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11px]">Felt</span>
      </NuxtLink>
    </li>
  </TransitionGroup>
  <div v-if="quakes.length > limit" class="p-3 text-center">
    <Button variant="outline" @click="limit += LIST_PAGE">Show {{ Math.min(LIST_PAGE, quakes.length - limit) }} more of {{ quakes.length - limit }}</Button>
  </div>
</template>

<style scoped>
.row-move { transition: transform 0.5s var(--ease-entrance); }
.row-enter-active { transition: transform 0.5s var(--ease-entrance), opacity 0.4s; }
.row-enter-from { opacity: 0; transform: translateY(-24px); }
.row-leave-active { position: absolute; opacity: 0; }
</style>
