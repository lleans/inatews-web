<script setup lang="ts">
/* The traces on one shared time axis. Pointing, tapping or focusing reads the time at that place. */
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { wibSeconds } from '~/lib/format'
import TimeAxis from './TimeAxis.vue'
import TraceRow from './TraceRow.vue'
import type { Snapshot } from './recorder'
import type { Row } from './useSeismograms'
import { span } from './words'

const { rows, view, age } = defineProps<{ rows: Row[], view: Snapshot, age: (end: number) => string, first?: string }>()
defineEmits<{ retry: [code: string] }>()
const active = defineModel<string | null>('active', { required: true })

const cursor = ref<number | null>(null) // 0 to 1 along the time axis
const top = ref(0) // of the reading, so that it sits just above the finger or pointer
const reading = useTemplateRef('reading')
const clamp = (v: number) => Math.min(1, Math.max(0, v))

const readout = computed(() => {
  if (cursor.value === null) return ''
  const t = view.from + cursor.value * (view.to - view.from)
  return `${wibSeconds(t)} WIB${view.rolling ? '' : ` · ${span((t - view.origin) / 1000)} after the quake`}`
})

function point(e: PointerEvent) {
  const own = (e.target as Element).closest('button, a')
  if (own && e.pointerType !== 'mouse') return
  if (own?.matches('a')) return void (cursor.value = null) // its tooltip is enough
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  cursor.value = clamp((e.clientX - box.left) / box.width)
  top.value = Math.max(0, e.clientY - box.top - 48)
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse') cursor.value = null
}
function focus() {
  if (cursor.value !== null) return
  cursor.value = 0.5
  top.value = 0
}
function key(e: KeyboardEvent) {
  const step = e.shiftKey ? 0.05 : 0.005
  const at = cursor.value ?? 0.5
  const next = ({ ArrowLeft: at - step, ArrowRight: at + step, Home: 0, End: 1 } as Record<string, number>)[e.key]
  if (e.key === 'Escape' && cursor.value !== null) cursor.value = null
  else if (next === undefined) return
  else cursor.value = clamp(next)
  e.preventDefault()
  nextTick(() => reading.value?.scrollIntoView({ block: 'nearest' }))
}
</script>

<template>
  <div>
    <div
      class="relative cursor-crosshair touch-pan-y outline-offset-4" tabindex="0" role="group"
      aria-label="Traces, nearest station first. Left and right arrow keys read the time."
      @pointermove="point" @pointerdown="point" @pointerleave="leave" @pointercancel="cursor = null"
      @focus="focus" @blur="cursor = null" @keydown.self="key"
    >
      <TimeAxis :from="view.from" :to="view.to" :origin="view.origin" :rolling="view.rolling" />
      <div class="space-y-6 py-6">
        <TraceRow
          v-for="row in rows" :key="row.code" :row="row" :from="view.from" :to="view.to"
          :age="view.live && row.end ? age(row.end) : ''" :class="row.code.split('.')[1] === first && 'text-first'"
          @retry="$emit('retry', row.code)" @point="active = row.code" @leave="active = null"
        />
      </div>
      <TimeAxis :from="view.from" :to="view.to" :origin="view.origin" :rolling="view.rolling" />
      <template v-if="cursor !== null">
        <div class="pointer-events-none absolute inset-y-0 w-px bg-muted-foreground opacity-60" :style="{ left: `${cursor * 100}%` }" />
        <span
          ref="reading" class="surface t-body pointer-events-none absolute scroll-mt-28 whitespace-nowrap rounded-full px-3 py-1 tabular-nums" aria-hidden="true"
          :style="{ top: `${top}px`, left: `${cursor * 100}%`, transform: `translateX(-${cursor * 100}%)` }"
        >{{ readout }}</span>
      </template>
    </div>
    <p class="sr-only" aria-live="polite">{{ readout }}</p>
  </div>
</template>
