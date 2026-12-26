<script setup lang="ts">
/* This quake or live, filtered or raw, the key to the marks, and one line on how far the recordings are. */
import { computed } from 'vue'
import EstimateMark from '~/components/EstimateMark.vue'
import SegmentedSwitch from '~/components/detail/parts/SegmentedSwitch.vue'
import type { Snapshot } from './recorder'

const { view, waiting, total } = defineProps<{ view: Snapshot, waiting: number, total: number }>()
defineEmits<{ follow: [on: boolean] }>()
const raw = defineModel<boolean>('raw', { required: true })

const modes = computed<{ id: 'quake' | 'live', label: string }[]>(() => [
  { id: 'quake', label: 'This quake' },
  { id: 'live', label: view.recent ? 'Live' : 'Live now' },
])

const note = computed(() => {
  if (waiting) return `Loading recordings, ${total - waiting} of ${total}`
  if (view.live) {
    if (view.hidden) return 'Paused'
    return view.rolling ? 'Last 10 minutes, WIB' : ''
  }
  if (view.stopped) return 'Live stopped'
  return view.to > view.now ? 'Recording in progress' : ''
})
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <SegmentedSwitch :model-value="view.live ? 'live' : 'quake'" :options="modes" label="Time shown" @update:model-value="id => $emit('follow', id === 'live')" />
      <label class="t-caption flex min-h-11 cursor-pointer items-center gap-2">
        <input v-model="raw" type="checkbox" class="size-4 accent-foreground">Raw (no filter)
      </label>
    </div>
    <p class="t-caption mt-4 flex flex-wrap gap-x-4"><span><b>P</b> first wave</span><span><b>S</b> strong wave</span><span>dashed or <EstimateMark /> estimated</span><span>scales differ</span></p>
    <p class="t-caption mt-2 min-h-[1lh]" role="status">{{ note }}</p>
  </div>
</template>
