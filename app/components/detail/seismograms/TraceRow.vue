<script setup lang="ts">
/* One station. The box has the same height before and after its recording arrives. One without a recording has no box. */
import { useDevicePixelRatio, useMutationObserver, useResizeObserver, useTimeout } from '@vueuse/core'
import { computed, useTemplateRef, watch, watchPostEffect } from 'vue'
import PlaceHeading from '~/components/PlaceHeading.vue'
import { Button } from '~/components/ui/button'
import { stationCode } from '~/lib/stationHistory'
import { drawTrace } from './draw'
import type { Row } from './useSeismograms'
import { distance } from './words'

const { row, from, to, age = '' } = defineProps<{ row: Row, from: number, to: number, age?: string, /** By another link: then only its own two links can be used. */ covered?: boolean }>()
defineEmits<{ retry: [], point: [], leave: [] }>()

/* A clear recording needs no words: the trace shows it. */
const caption = computed(() => (row.trace ? [row.state === 'clear' ? '' : row.words, row.note, age].filter(Boolean).join(' · ') : ''))

/** The service often takes 10 to 20 s; the reader should know that it is not stuck. */
const { ready: slow, start } = useTimeout(8000, { controls: true })
watch([() => row.waiting, () => from], start) // a new load changes the words, or only the time shown if one was still running

const canvas = useTemplateRef('canvas')
function draw() {
  if (canvas.value && row.trace) drawTrace(canvas.value, { ...row.trace, from, to, marks: row.marks })
}
watchPostEffect(draw)
useResizeObserver(canvas, draw)
useMutationObserver(document.documentElement, draw, { attributeFilter: ['class'] }) // theme change
const { pixelRatio } = useDevicePixelRatio()
watch(pixelRatio, draw)
</script>

<template>
  <div class="space-y-3" @pointerenter="$emit('point')" @pointerleave="$emit('leave')">
    <PlaceHeading as="h3" :source="row.source" source-tip="Open this recording at EarthScope" :at="row.state === 'none' ? null : row">
      <span v-if="covered" class="block truncate">{{ row.place }}</span>
      <button v-else type="button" class="relative flex max-w-full before:absolute before:-bottom-1 before:-left-2 before:-top-5 before:right-0" @focus.stop="$emit('point')" @blur="$emit('leave')" @click="$emit('point')">
        <span class="relative truncate" :title="row.place" :lang="stationCode(row.code) ? 'id' : undefined">{{ row.place }}</span>
      </button>
      <template v-if="row.state === 'none'" #description>{{ row.words }}</template>
      <template #end>{{ distance(row.km) }}</template>
    </PlaceHeading>
    <div v-if="row.state !== 'none'" :inert="covered">
      <canvas v-if="row.trace" ref="canvas" role="img" :aria-label="row.label" class="trace block h-28 w-full font-mono" />
      <div v-else class="t-caption flex min-h-28 flex-col items-center justify-center gap-2 rounded-xl bg-muted/50 px-4 py-2 text-center">
        <span>{{ slow && row.state === 'loading' ? 'Slow response' : row.waiting }}</span>
        <Button v-if="row.state === 'error'" variant="outline" @click="$emit('retry')">Try again</Button>
      </div>
      <p class="t-caption mt-1 min-h-[1lh]">{{ caption }}</p>
    </div>
  </div>
</template>

<style scoped>
/* revealed once, when the recording first arrives */
.trace { animation: reveal 0.7s var(--ease-entrance); }
@keyframes reveal { from { clip-path: inset(0 100% 0 0); } }
</style>
