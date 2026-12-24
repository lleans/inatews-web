<script setup lang="ts">
/* The changes worth telling, oldest first. */
import { ref } from 'vue'
import { Button } from '~/components/ui/button'
import { formatMinutes, type RevisionPoint } from '~/lib/revisions'
import Tip from '~/components/Tip.vue'
import ChartMark from './ChartMark.vue'

/** `active` is the revision being pointed at here, on the chart or on the map. */
const { steps, active } = defineProps<{ steps: { point: RevisionPoint, changes: string[] }[], active: RevisionPoint | null }>()
const emit = defineEmits<{ point: [point: RevisionPoint], leave: [] }>()

const FIRST = 5
const all = ref(false)
</script>

<template>
  <ol>
    <li v-for="step in all ? steps : steps.slice(0, FIRST)" :key="step.point.ms">
      <button
        type="button" class="-mx-3 grid min-h-14 w-[calc(100%+1.5rem)] grid-cols-[1rem_4.5rem_minmax(0,1fr)] items-baseline gap-2 rounded-xl px-3 py-4 text-left transition-colors"
        :class="step.point === active ? 'bg-foreground/8' : 'hover:bg-foreground/5'"
        @pointerenter="emit('point', step.point)" @pointerleave="emit('leave')" @focus="emit('point', step.point)" @blur="emit('leave')" @click="emit('point', step.point)"
      >
        <Tip :text="step.point.manual ? 'Checked by an analyst' : 'Automatic'"><span role="img" class="p-1 -m-1"><svg width="10" height="10" aria-hidden="true"><ChartMark :x="5" :y="5" :manual="step.point.manual" /></svg></span></Tip>
        <span class="t-caption tabular-nums">{{ formatMinutes(step.point.t) }}</span>
        <span class="t-body"><span v-for="change in step.changes" :key="change" class="block">{{ change }}</span></span>
      </button>
    </li>
  </ol>
  <Button v-if="!all && steps.length > FIRST" variant="outline" class="mt-4" @click="all = true">Show all {{ steps.length }}</Button>
</template>
