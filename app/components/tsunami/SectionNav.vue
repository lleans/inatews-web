<script setup lang="ts">
/* The two parts of the site. While BMKG warns of a tsunami, the second one says so in red. */
import { TriangleAlert } from '@lucide/vue'
import { useActiveWarning } from './useTsunamis'

defineProps<{ here: 'quakes' | 'tsunami' }>()
const active = useActiveWarning()
const LINK = 'relative flex h-11 items-center gap-2 text-[15px] font-semibold transition-colors'
</script>

<template>
  <nav class="flex gap-6 px-5 pt-2 lg:px-6 lg:pt-3" aria-label="Sections">
    <NuxtLink to="/" :class="[LINK, here === 'quakes' ? 'on' : 'text-muted-foreground hover:text-foreground']" :aria-current="here === 'quakes' ? 'page' : undefined">Earthquakes</NuxtLink>
    <NuxtLink v-if="active" to="/tsunami" class="-ml-2 flex h-11 items-center gap-2 rounded-full bg-hot-solid px-4 text-[15px] font-semibold text-white" :aria-current="here === 'tsunami' ? 'page' : undefined">
      <TriangleAlert class="size-4" aria-hidden="true" />Tsunami warning
    </NuxtLink>
    <NuxtLink v-else to="/tsunami" :class="[LINK, here === 'tsunami' ? 'on' : 'text-muted-foreground hover:text-foreground']" :aria-current="here === 'tsunami' ? 'page' : undefined">Tsunami</NuxtLink>
  </nav>
</template>

<style scoped>
.on::after { content: ''; position: absolute; inset-inline: 0; bottom: 4px; height: 2px; border-radius: 1px; background: var(--foreground); }
</style>
