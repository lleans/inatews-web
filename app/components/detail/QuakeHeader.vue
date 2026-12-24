<script setup lang="ts">
import type { Quake } from '~/types/api'
import { BadgeCheck, CircleDashed } from '@lucide/vue'
import Magnitude from '~/components/Magnitude.vue'
import Tip from '~/components/Tip.vue'
import { useArrivals } from '~/composables/useArrivals'
import { useNow } from '~/composables/useNow'
import { formatDepth, formatMag, since, sinceShort, wibShort } from '~/lib/format'
import { placeLang, placeName } from '~/lib/places'

const { quake } = defineProps<{ quake: Quake }>()
const now = useNow()
const { revised } = useArrivals()
</script>

<template>
  <div class="flex min-w-0 flex-1 items-center gap-4 lg:gap-5">
    <div data-shrink="figure" class="grid shrink-0"><Tip sign text="Magnitude, from BMKG" :label="`Magnitude ${formatMag(quake.mag)}`"><Magnitude :mag="quake.mag" size="big" /></Tip></div>
    <div class="min-w-0 flex-1">
      <h1 data-shrink="title" class="text-[17px] font-semibold leading-tight tracking-tight text-balance lg:text-xl" :lang="placeLang(quake)">{{ placeName(quake.place) }}</h1>
      <p data-shrink="rest" class="t-caption mt-1 tabular-nums">
        <span class="lg:hidden">{{ sinceShort(quake.time, now) }}</span>
        <span class="hidden lg:inline">{{ since(quake.time, now) }} · {{ wibShort(quake.time) }}</span>
      </p>
      <div data-shrink="rest" class="t-caption flex items-center gap-x-1.5">
        <span :class="revised[quake.id] && 'font-medium text-warm'" :role="revised[quake.id] ? 'status' : undefined">{{ revised[quake.id] ?? formatDepth(quake.depth) }}</span>
        <Tip v-if="quake.reviewed" sign text="Checked by BMKG staff"><BadgeCheck class="size-4 text-ok" aria-hidden="true" /></Tip>
        <Tip v-else-if="quake.reviewed === false" sign text="Automatic, not checked yet"><CircleDashed class="size-4" aria-hidden="true" /></Tip>
      </div>
    </div>
  </div>
</template>
