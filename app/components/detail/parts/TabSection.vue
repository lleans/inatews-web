<script setup lang="ts">
/* A titled part of a tab. The `info` slot goes behind a small button beside the title.
   `to` names the tab that has more; its title is then the way there. */
import { ChevronRight } from '@lucide/vue'
import InfoTip from './InfoTip.vue'

defineProps<{ title: string, to?: string }>()
const id = useRoute().params.id
</script>

<template>
  <section>
    <h3 class="t-body mb-4 flex items-center gap-1.5 font-semibold">
      <NuxtLink v-if="to" :to="`/quake/${id}/${to}`" replace class="group relative flex items-center gap-1 before:absolute before:-inset-3">
        {{ title }}<ChevronRight class="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </NuxtLink>
      <template v-else>{{ title }}</template>
      <InfoTip v-if="$slots.info" :label="`About: ${title}`"><slot name="info" /></InfoTip>
    </h3>
    <slot />
  </section>
</template>
