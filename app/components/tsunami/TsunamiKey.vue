<script setup lang="ts">
/* The map key of the Tsunami pages: what is drawn, and whose it is. BMKG's model, our calculation, a measurement. */
import { computed } from 'vue'
import { CLASSES, waterFill, waterScale } from '~/lib/tsunami/water'
import { useLayerSwitches } from './useEventMap'

const { on, state } = useLayerSwitches()
const shown = computed(() => (['height', 'coast'] as const).filter(name => on[name] && state[name] !== 'none' && state[name] !== 'failed'))
const SHORT = ['< 0.5', '0.5–3', '> 3 m']
const missing = computed(() => (['height', 'coast'] as const).some(name => on[name] && (state[name] === 'none' || state[name] === 'failed')))
</script>

<template>
  <div class="space-y-1 py-2 lg:py-0.5">
    <p v-if="shown.length" class="flex items-center gap-2 whitespace-nowrap">
      <span class="font-medium text-foreground">BMKG model</span>
      <span v-for="(text, step) in CLASSES" :key="text" class="flex items-center gap-1">
        <i class="h-2.5 rounded-[3px]" :class="on.height ? 'w-3.5' : 'w-2.5'" :style="{ background: on.height ? waterScale(step as 0 | 1 | 2) : waterFill(step as 0 | 1 | 2) }" /><span aria-hidden="true">{{ SHORT[step] }}</span><span class="sr-only">{{ text }}</span>
      </span>
    </p>
    <p v-if="missing">BMKG’s map is not available here.</p>
    <p v-if="state.lines === 'shown'" class="flex items-center gap-2"><i class="h-px w-4 bg-foreground/70" aria-hidden="true" /><span>First wave, <span aria-hidden="true">≈</span> our calculation</span></p>
    <p v-if="!shown.length && !missing"><span class="font-medium text-foreground">Chips</span> height at the gauge</p>
  </div>
</template>
