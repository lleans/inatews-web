<script setup lang="ts">
/* This quake or live, filtered or raw, the key to the marks, and one line on what is still to come. */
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
  if (waiting) return `Waiting for ${waiting} of ${total} recordings.`
  if (view.live) {
    if (view.hidden) return 'Paused.'
    return view.rolling ? 'Last 10 minutes, WIB.' : 'Updates every 30 s.'
  }
  if (view.stopped) return 'Live stopped after 30 minutes.'
  return view.to > view.now ? 'The rest is still to come.' : ''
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
    <p class="t-caption mt-4 flex flex-wrap gap-x-4"><span><b>P</b> first wave</span><span><b>S</b> strong wave</span><span>dashed or <EstimateMark /> our estimate</span><span>scales differ</span></p>
    <p class="t-caption mt-2 min-h-[1lh]" role="status">{{ note }}</p>
  </div>
</template>
