<script setup lang="ts">
/* What BMKG says about a tsunami: one line, unless there is a warning, for this quake or for another. */
import type { QuakeDetail } from '~/types/api'
import { ChevronRight, Waves } from '@lucide/vue'
import { computed } from 'vue'
import { useActiveWarning } from '~/components/tsunami/useTsunamis'
import WarningBlock from '~/components/tsunami/WarningBlock.vue'
import { BMKG_TSUNAMI } from '~/lib/links'
import { useMinute } from '~/composables/useNow'
import { useQuakes } from '~/composables/useQuakes'
import { tsunamiState } from '~/lib/overview'
import { isEarly } from '~/lib/tsunami/state'

const { detail, own } = defineProps<{
  detail: QuakeDetail
  /** Only the line about this quake, not the warning for another. */
  own?: boolean
}>()

const LINE = {
  'ended': 'Tsunami warning ended, says',
  'unknown': 'Tsunami warning not closed by',
  'clear': 'No tsunami expected, says',
  'silent': 'Tsunami not mentioned by',
  'no-alert': 'No tsunami message from',
} as const
const now = useMinute()
const { phase, state: connection, cut } = useQuakes()
const warned = useActiveWarning(() => detail.quake)
const quake = computed(() => (own ? null : warned.value) ?? detail.quake)
const state = computed(() => tsunamiState({ ...detail, quake: quake.value }, now.value))
/** The line and the link it ends in; null when the warning is all there is to tell. */
const line = computed<[words: string, link: string] | null>(() => {
  const { kind } = state.value
  if (kind === 'active') return null
  if (kind === 'clear' && warned.value) return ['No tsunami expected from this quake, says', 'BMKG']
  if (kind === 'silent' || kind === 'no-alert') {
    if (warned.value) return null // beside a warning, "no message" would sound as if there were none
    if (cut.value) return ['We cannot reach BMKG’s messages now.', 'Check BMKG']
    // until we hear BMKG and have the list, which knows of other quakes' warnings, silence says nothing
    if (phase.value !== 'ready' || connection.value !== 'live') return ['', 'Check BMKG']
    if (isEarly(quake.value, now.value)) return ['No tsunami message so far from', 'BMKG']
  }
  return [LINE[kind], 'BMKG']
})
</script>

<template>
  <div v-if="state.kind === 'active' || line" class="space-y-6">
    <WarningBlock v-if="state.kind === 'active'" :headline="state.headline" />
    <p v-else-if="line" class="t-body flex items-center gap-3">
      <Waves class="size-5 shrink-0" :class="state.kind === 'clear' && phase === 'ready' && !warned ? 'text-ok' : 'text-muted-foreground'" aria-hidden="true" />
      <span>{{ line[0] }} <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="relative font-medium underline underline-offset-4 before:absolute before:-inset-3">{{ line[1] }}</a></span>
    </p>
    <NuxtLink v-if="quake.tsunami" :to="`/tsunami/${quake.id}`" class="group flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-muted px-5 font-semibold transition-colors hover:bg-foreground/10">
      See the tsunami<ChevronRight class="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>
