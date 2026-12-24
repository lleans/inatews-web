<script setup lang="ts">
/* The button for what else the map can show. Its panel is fetched at the first tap,
   so it stays out of the first download. */
import { Layers } from '@lucide/vue'
import { PopoverRoot, PopoverTrigger } from 'reka-ui'
import { defineAsyncComponent, ref } from 'vue'
import Tip from '~/components/Tip.vue'
import { Button } from '~/components/ui/button'
import { useFollow } from '~/composables/useFollow'

const LayersPanel = defineAsyncComponent(() => import('./LayersPanel.vue'))
const { menuOpen } = useFollow()
const wanted = ref(false)
</script>

<template>
  <PopoverRoot v-model:open="menuOpen" @update:open="wanted = true">
    <Tip text="Map layers" side="bottom">
      <PopoverTrigger as-child><Button variant="ghost" size="icon"><Layers /></Button></PopoverTrigger>
    </Tip>
    <LayersPanel v-if="wanted" />
  </PopoverRoot>
</template>
