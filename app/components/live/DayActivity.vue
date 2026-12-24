<script setup lang="ts">
import type { Quake } from '~/types/api'
import { computed } from 'vue'
import { useMinute } from '~/composables/useNow'

const { quakes } = defineProps<{ quakes: Quake[] }>()
const minute = useMinute()

const hours = computed(() => {
  const all = Array.from({ length: 24 }, () => ({ count: 0, strongest: 0 }))
  for (const q of quakes) {
    const hour = all[23 - Math.floor((minute.value - Date.parse(q.time)) / 3600e3)]
    if (!hour) continue
    hour.count += 1
    hour.strongest = Math.max(hour.strongest, q.mag ?? 0)
  }
  return all
})
const total = computed(() => hours.value.reduce((n, h) => n + h.count, 0))
const most = computed(() => Math.max(1, ...hours.value.map(h => h.count)))
const strongest = computed(() => Math.max(...hours.value.map(h => h.strongest)))
</script>

<template>
  <figure class="flex items-end gap-4 border-y border-border px-4 py-3 lg:px-5">
    <figcaption class="shrink-0 text-[13px] leading-snug text-muted-foreground">
      <strong class="block text-foreground tabular-nums">{{ total }} earthquakes</strong>
      in 24 h, up to M{{ strongest.toFixed(1) }}
    </figcaption>
    <div class="min-w-0 flex-1">
      <div class="flex h-8 items-end gap-0.5" role="img" :aria-label="`Earthquakes per hour over the last 24 hours, at most ${most} in one hour`">
        <span
          v-for="(hour, i) in hours" :key="i"
          class="min-h-px flex-1 rounded-t-[2px]" :class="hour.strongest >= 5 ? 'bg-warm' : 'bg-foreground/35'"
          :style="{ height: `${(hour.count / most) * 100}%` }"
          :title="`${23 - i} h ago: ${hour.count}${hour.count ? `, strongest M${hour.strongest.toFixed(1)}` : ''}`"
        />
      </div>
      <div class="mt-1 flex justify-between text-[10px] text-muted-foreground">
        <span>24 h ago</span><span v-if="strongest >= 5">amber: M5+</span><span>now</span>
      </div>
    </div>
  </figure>
</template>
