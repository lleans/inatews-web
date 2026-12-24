<script setup lang="ts">
/* Tsunami or not, in one line, for a quake in the list. It only ever repeats BMKG. */
import type { Quake } from '~/types/api'
import { computed } from 'vue'
import { useMinute } from '~/composables/useNow'
import { BMKG_TSUNAMI } from '~/lib/links'
import { warningState } from '~/lib/tsunami/state'

const { quake } = defineProps<{ quake: Quake }>()
const minute = useMinute()
const warning = computed(() => warningState(quake, minute.value))
/** BMKG's first message can take a few minutes, so silence means little at first. */
const early = computed(() => minute.value - Date.parse(quake.time) < 10 * 60e3)
</script>

<template>
  <div v-if="warning === 'active'" class="rounded-xl bg-hot-solid p-3 text-sm text-white" role="alert">
    <strong class="block font-semibold">BMKG has issued a tsunami warning</strong>
    <span class="mt-1 block text-[13px] leading-snug" lang="id">{{ quake.tsunami!.headline }}</span>
    <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="mt-2 inline-block font-medium underline underline-offset-4">Follow BMKG’s instructions</a>
    <NuxtLink v-if="quake.wibIds[0]" :to="`/tsunami/${quake.wibIds[0]}`" class="ml-4 mt-2 inline-block font-medium underline underline-offset-4">Coasts and heights</NuxtLink>
  </div>
  <p v-else class="text-[13px] text-muted-foreground">
    <template v-if="warning === 'ended'">BMKG’s tsunami warning has ended.</template>
    <template v-else-if="warning">Tsunami warning not closed by <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="text-foreground underline underline-offset-4">BMKG</a>.</template>
    <template v-else>No tsunami message from BMKG{{ early ? ' so far' : '' }}.</template>
    <NuxtLink v-if="quake.tsunami && quake.wibIds[0]" :to="`/tsunami/${quake.wibIds[0]}`" class="ml-1 whitespace-nowrap text-foreground underline underline-offset-4">See the tsunami</NuxtLink>
    <a v-if="!warning" :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="ml-1 whitespace-nowrap text-foreground underline underline-offset-4">Check BMKG</a>
  </p>
</template>
