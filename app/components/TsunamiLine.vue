<script setup lang="ts">
/* Tsunami or not, in one line, for a quake in the list. It only ever repeats BMKG. While a warning is in force, also
   that of another quake, it is all this tells. */
import type { Quake } from '~/types/api'
import { computed } from 'vue'
import { useActiveWarning } from '~/components/tsunami/useTsunamis'
import { useMinute } from '~/composables/useNow'
import { useQuakes } from '~/composables/useQuakes'
import { BMKG_TSUNAMI } from '~/lib/links'
import { isEarly, isLong, warningState } from '~/lib/tsunami/state'

const { quake } = defineProps<{ quake: Quake }>()
const { phase, state, cut } = useQuakes()
const minute = useMinute()
const warned = useActiveWarning(() => quake)
const warning = computed(() => warningState(quake, minute.value))
</script>

<template>
  <div v-if="warned" class="rounded-xl bg-hot-solid p-3 text-sm text-white" role="alert">
    <strong class="block font-semibold">BMKG has issued a tsunami warning</strong>
    <!-- all of a long one is on the page of coasts and heights; here it would push the links out of sight -->
    <span class="mt-1 text-[13px] leading-snug" :class="isLong(warned.tsunami!.headline) ? 'line-clamp-4' : 'block'" lang="id">{{ warned.tsunami!.headline }}</span>
    <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="mt-2 inline-block font-medium underline underline-offset-4">Follow BMKG’s instructions</a>
    <NuxtLink :to="`/tsunami/${warned.id}`" class="ml-4 mt-2 inline-block font-medium underline underline-offset-4">Coasts and heights</NuxtLink>
  </div>
  <p v-else class="text-[13px] text-muted-foreground">
    <template v-if="warning === 'ended'">BMKG’s tsunami warning has ended.</template>
    <template v-else-if="warning">Tsunami warning not closed by <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="text-foreground underline underline-offset-4">BMKG</a>.</template>
    <template v-else-if="cut">We cannot reach BMKG’s messages now.</template>
    <template v-else-if="phase === 'ready' && state === 'live'">No tsunami message from BMKG{{ isEarly(quake, minute) ? ' so far' : '' }}.</template>
    <NuxtLink v-if="quake.tsunami" :to="`/tsunami/${quake.id}`" class="ml-1 whitespace-nowrap text-foreground underline underline-offset-4">See the tsunami</NuxtLink>
    <a v-if="!warning" :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="ml-1 whitespace-nowrap text-foreground underline underline-offset-4">Check BMKG</a>
  </p>
</template>
