<script setup lang="ts">
/* What BMKG says about a tsunami: one line, unless there is a warning. */
import type { QuakeDetail } from '~/types/api'
import { ChevronRight, Waves } from '@lucide/vue'
import { computed } from 'vue'
import WarningBlock from '~/components/tsunami/WarningBlock.vue'
import { BMKG_TSUNAMI } from '~/lib/links'
import { useMinute } from '~/composables/useNow'
import { tsunamiState } from '~/lib/overview'

const { detail } = defineProps<{ detail: QuakeDetail }>()

const LINE = {
  'ended': 'Tsunami warning ended, says',
  'unknown': 'Tsunami warning not closed by',
  'clear': 'No tsunami expected, says',
  'silent': 'Tsunami not mentioned by',
  'no-alert': 'No tsunami message from',
} as const
const now = useMinute()
const state = computed(() => tsunamiState(detail, now.value))
/** Any alert's id finds the tsunami it belongs to. */
const event = computed(() => (detail.quake.tsunami ? detail.quake.wibIds[0] : undefined))
</script>

<template>
  <div class="space-y-6">
    <WarningBlock v-if="state.kind === 'active'" :headline="state.headline" />
    <p v-else class="t-body flex items-center gap-3">
      <Waves class="size-5 shrink-0" :class="state.kind === 'clear' ? 'text-ok' : 'text-muted-foreground'" aria-hidden="true" />
      <span>{{ LINE[state.kind] }} <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="relative font-medium underline underline-offset-4 before:absolute before:-inset-3">BMKG</a></span>
    </p>
    <NuxtLink v-if="event" :to="`/tsunami/${event}`" class="group flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-muted px-5 font-semibold transition-colors hover:bg-foreground/10">
      See the tsunami<ChevronRight class="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>
