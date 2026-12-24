<script setup lang="ts">
/* A warning that is in force: BMKG's word and the way to its instructions, before anything else. */
import { ExternalLink, TriangleAlert } from '@lucide/vue'
import { computed, ref } from 'vue'
import { BMKG_TSUNAMI } from '~/lib/links'
import { isLong } from '~/lib/tsunami/state'

const { headline } = defineProps<{ headline: string }>()
const whole = ref(false)
const cut = computed(() => isLong(headline) && !whole.value)
</script>

<template>
  <div class="space-y-4 rounded-2xl bg-hot-solid p-6 text-white" role="alert">
    <p class="flex items-center gap-3 text-[28px] font-bold leading-tight tracking-tight"><TriangleAlert class="size-9 shrink-0" aria-hidden="true" />Tsunami warning</p>
    <p class="t-body font-medium">On the coast? Follow BMKG and local authorities now.</p>
    <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="flex h-12 items-center justify-center gap-2 rounded-full bg-white font-semibold text-black">BMKG instructions<ExternalLink class="size-4" aria-hidden="true" /></a>
    <div>
      <p class="t-body" :class="{ 'line-clamp-4': cut }" lang="id">{{ headline }}</p>
      <button v-if="cut" type="button" class="relative mt-1 font-medium underline underline-offset-4 before:absolute before:-inset-3" @click="whole = true">Read all</button>
    </div>
  </div>
</template>
