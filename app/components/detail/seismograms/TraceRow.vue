<script setup lang="ts">
/* One station. The box has the same height before and after its recording arrives. */
import { useDevicePixelRatio, useMutationObserver, useResizeObserver, useTimeout } from '@vueuse/core'
import { computed, useTemplateRef, watch, watchPostEffect } from 'vue'
import PlaceLink from '~/components/PlaceLink.vue'
import { Button } from '~/components/ui/button'
import { drawTrace } from './draw'
import type { Row } from './useSeismograms'
import { distance } from './words'

const { row, from, to, age = '' } = defineProps<{ row: Row, from: number, to: number, age?: string, /** With its coordinates and a link to look them up. */ place?: boolean }>()
defineEmits<{ retry: [], point: [], leave: [] }>()

/* A clear recording needs no words: the trace shows it. */
const caption = computed(() => (row.trace ? [row.state === 'clear' ? '' : row.words, row.note, age].filter(Boolean).join(' · ') : ''))

/** The service often takes 10 to 20 s; the reader should know that it is not stuck. */
const slow = useTimeout(8000)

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
  <div @pointerenter="$emit('point')" @pointerleave="$emit('leave')">
    <button type="button" class="flex min-h-11 max-w-full items-center gap-2 text-left lg:min-h-8" @focus.stop="$emit('point')" @blur="$emit('leave')" @click="$emit('point')">
      <span class="t-body truncate font-semibold" :title="row.place">{{ row.place }}</span>
      <span class="t-caption shrink-0">{{ distance(row.km) }}</span>
    </button>
    <PlaceLink v-if="place" :at="row" class="mb-2" />
    <canvas v-if="row.trace" ref="canvas" role="img" :aria-label="row.label" class="trace block h-28 w-full font-mono" />
    <div v-else class="t-caption mt-2 flex min-h-28 flex-col items-center justify-center gap-2 rounded-xl bg-muted/50 px-4 py-2 text-center">
      <span>{{ slow && row.state === 'loading' ? 'Slow service, still waiting…' : row.waiting }}</span>
      <Button v-if="row.state === 'error'" variant="outline" @click="$emit('retry')">Try again</Button>
    </div>
    <p class="t-caption mt-1 min-h-[1lh]">{{ caption }}</p>
  </div>
</template>

<style scoped>
/* revealed once, when the recording first arrives */
.trace { animation: reveal 0.7s var(--ease-entrance); }
@keyframes reveal { from { clip-path: inset(0 100% 0 0); } }
</style>
