<script setup lang="ts">
import type { Quake } from '~/types/api'
import { onClickOutside } from '@vueuse/core'
import { computed, ref, useTemplateRef } from 'vue'
import { useMinute } from '~/composables/useNow'
import { formatMag } from '~/lib/format'

const { quakes } = defineProps<{ quakes: Quake[] }>()
const minute = useMinute()

const hours = computed(() => {
  const all = Array.from({ length: 24 }, () => ({ count: 0, strongest: null as number | null }))
  for (const q of quakes) {
    const hour = all[23 - Math.floor((minute.value - Date.parse(q.time)) / 3600e3)]
    if (!hour) continue
    hour.count += 1
    hour.strongest = q.mag === null ? hour.strongest : Math.max(hour.strongest ?? 0, q.mag)
  }
  return all
})
const total = computed(() => hours.value.reduce((n, h) => n + h.count, 0))
const most = computed(() => Math.max(1, ...hours.value.map(h => h.count)))
const strongest = computed(() => Math.max(...hours.value.map(h => h.strongest ?? 0)))

/** The hour pointed at. All of its column counts, as the bar of a quiet hour is hardly there. */
const at = ref<number | null>(null)
const bars = useTemplateRef('bars')
function point(e: PointerEvent) {
  const box = bars.value!.getBoundingClientRect()
  at.value = Math.min(23, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * 24)))
}
// a finger leaves its hour on show until it taps elsewhere
onClickOutside(bars, () => { at.value = null })
const read = computed(() => {
  if (at.value === null) return null
  const { count, strongest: top } = hours.value[at.value]!
  // moved back by as much of its own width as it stands along the bars, so it never leaves them
  const along = (at.value + 0.5) / 24 * 100
  return {
    count: count === 0 ? 'No quakes' : count === 1 ? '1 quake' : `${count} quakes`,
    top: top === null ? '' : count === 1 ? `M${formatMag(top)}` : `up to M${formatMag(top)}`,
    when: at.value === 23 ? 'last hour' : `${23 - at.value} h ago`,
    place: { left: `${along}%`, transform: `translateX(-${along}%)` },
  }
})
</script>

<template>
  <figure class="flex items-end gap-4 border-y border-border px-4 py-3 lg:px-5">
    <figcaption class="shrink-0 text-[13px] leading-snug text-muted-foreground">
      <strong class="block text-foreground tabular-nums">{{ total }} earthquakes</strong>
      in 24 h, up to M{{ strongest.toFixed(1) }}
    </figcaption>
    <div class="min-w-0 flex-1">
      <div
        ref="bars" class="relative flex h-8 touch-pan-y items-end gap-0.5 before:absolute before:-inset-y-2 before:inset-x-0" role="img"
        :aria-label="`Earthquakes per hour over the last 24 hours, at most ${most} in one hour`"
        @pointermove="point" @pointerdown="point" @pointerleave="e => { if (e.pointerType === 'mouse') at = null }"
      >
        <span
          v-for="(hour, i) in hours" :key="i"
          class="min-h-px flex-1 rounded-t-[2px] transition-colors duration-100"
          :class="(hour.strongest ?? 0) >= 5 ? ['bg-warm', at !== null && at !== i && 'opacity-60'] : at === i ? 'bg-foreground' : 'bg-foreground/35'"
          :style="{ height: `${(hour.count / most) * 100}%` }"
        />
        <p v-if="read" class="pointer-events-none absolute bottom-full z-1 mb-1 whitespace-nowrap rounded-full bg-foreground px-2.5 py-1 text-xs tabular-nums text-background" :style="read.place" aria-hidden="true">
          <strong class="font-semibold">{{ read.count }}</strong><template v-if="read.top">, {{ read.top }}</template>
        </p>
      </div>
      <div class="relative mt-1 flex justify-between text-[10px] text-muted-foreground">
        <span v-if="read" class="absolute whitespace-nowrap font-semibold text-foreground tabular-nums" :style="read.place" aria-hidden="true">{{ read.when }}</span>
        <span :class="read && 'opacity-0'">24 h ago</span><span v-if="strongest >= 5" :class="read && 'opacity-0'">amber: M5+</span><span :class="read && 'opacity-0'">now</span>
      </div>
    </div>
  </figure>
</template>
