<script setup lang="ts">
/* The map key of the Tsunami pages. */
import { computed } from 'vue'
import { CLASSES, waterFill } from '~/lib/tsunami/water'
import { useLayerSwitches } from './useEventMap'

const { on, state } = useLayerSwitches()
const shown = computed(() => (['height', 'coast'] as const).filter(name => on[name] && state[name] !== 'none' && state[name] !== 'failed'))
const SHORT = ['< 0.5', '0.5–3', '> 3 m']
const missing = computed(() => (['height', 'coast'] as const).some(name => on[name] && (state[name] === 'none' || state[name] === 'failed')))
</script>

<template>
  <div class="space-y-1.5 py-2 lg:py-0">
    <p v-if="shown.length" class="flex items-center gap-2.5 whitespace-nowrap">
      <span class="font-medium text-foreground">BMKG model</span>
      <span v-for="(text, step) in CLASSES" :key="text" class="flex items-center gap-1">
        <i class="size-2.5 rounded-[3px]" :style="{ background: waterFill(step as 0 | 1 | 2), opacity: step || on.coast ? 1 : 0.6 }" /><span aria-hidden="true">{{ SHORT[step] }}</span><span class="sr-only">{{ text }}</span>
      </span>
    </p>
    <p v-if="missing">BMKG’s layer is not available here.</p>
    <p v-else-if="!shown.length"><span class="font-medium text-foreground">Chips</span> height at the gauge</p>
  </div>
</template>
