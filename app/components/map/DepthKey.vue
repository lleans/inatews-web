<script setup lang="ts">
/* The three depth steps. Pointing at one, or tapping it, gives its range in km. */
import Tip from '~/components/Tip.vue'
import { DEPTH_BANDS, depthFill } from '~/lib/depth'
</script>

<template>
  <div class="flex items-center">
    <span class="mr-1 font-medium text-foreground">Depth</span>
    <Tip v-for="({ range }, band) in DEPTH_BANDS" :key="band" sign :text="range" :label="`${band}, ${range}`">
      <span class="flex h-6 items-center gap-1 px-1.5"><i class="size-2 rounded-full" :style="{ background: depthFill(band) }" />{{ band }}</span>
    </Tip>
  </div>
</template>
