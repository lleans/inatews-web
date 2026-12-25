<script setup lang="ts">
/* The course of the warning, message by message, and the coasts it named at each. */
import { ChevronDown, Pause, Play } from '@lucide/vue'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { computed, watch } from 'vue'
import Tip from '~/components/Tip.vue'
import { wibClock } from '~/lib/format'
import { byLevel, stepWords, type Step } from '~/lib/tsunami/events'
import { CLASSES, LEVELS, waterFill } from '~/lib/tsunami/water'
import { districtName } from '~/lib/tsunami/words'

const { steps } = defineProps<{ steps: Step[] }>()
const current = defineModel<number>({ required: true })

const step = computed(() => steps[current.value]!)
const levels = computed(() => byLevel(step.value.zones))

const { isActive: playing, pause, resume } = useIntervalFn(() => {
  if (current.value < steps.length - 1) current.value++
  if (current.value >= steps.length - 1) pause()
}, 1800, { immediate: false })
function toggle() {
  if (playing.value) return pause()
  current.value = current.value >= steps.length - 1 ? 0 : current.value
  resume()
}
watch(useDocumentVisibility(), now => now === 'hidden' && pause())
function go(i: number) {
  pause()
  current.value = i
}
function key(e: KeyboardEvent) {
  const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
  if (!move) return
  e.preventDefault()
  // `current` only follows once the page has taken the change
  const next = Math.max(0, Math.min(steps.length - 1, current.value + move))
  go(next)
  const buttons = (e.currentTarget as HTMLElement).querySelectorAll('button')
  buttons[next]?.focus()
}
</script>

<template>
  <div>
    <div v-if="steps.length > 1" class="mb-6 flex items-center gap-3">
      <Tip :text="playing ? 'Pause' : 'Play the messages'">
        <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full bg-foreground text-background transition-transform active:scale-95" @click="toggle">
          <Pause v-if="playing" class="size-4 fill-current" /><Play v-else class="size-4 translate-x-px fill-current" />
        </button>
      </Tip>
      <!-- many messages move closer together; where their times would touch, only the chosen one shows it -->
      <ol class="relative flex min-w-0 flex-1 justify-between" @keydown="key">
        <li class="absolute top-[21px] h-0.5 bg-border" :style="{ insetInline: `min(22px, ${50 / steps.length}%)` }" aria-hidden="true"><i class="block h-full bg-foreground transition-[width] duration-500 ease-entrance" :style="{ width: `${(current / (steps.length - 1)) * 100}%` }" /></li>
        <li v-for="(s, i) in steps" :key="s.message.wibId" class="@container relative w-11 min-w-0">
          <Tip :text="`${stepWords(s, i === 0)}${s.message.sentAt ? `, ${wibClock(s.message.sentAt)}` : ''}`"><button type="button" class="flex w-full flex-col items-center" :aria-current="i === current ? 'step' : undefined" :tabindex="i === current ? 0 : -1" @click="go(i)">
            <span class="grid size-11 place-items-center"><i class="rounded-full border-2 transition-all duration-300" :class="[i <= current ? 'border-foreground bg-foreground' : 'border-muted-foreground bg-card', i === current ? 'size-4' : 'size-2.5']" /></span>
            <span class="text-[11px] tabular-nums" :class="i === current ? 'font-semibold' : 'text-muted-foreground @max-[36px]:opacity-0'">{{ s.message.sentAt ? wibClock(s.message.sentAt) : '' }}</span>
          </button></Tip>
        </li>
      </ol>
    </div>
    <p class="t-figure" aria-live="polite">{{ stepWords(step, current === 0) }}<span v-if="steps.length === 1 && step.message.sentAt" class="t-caption ml-3 font-normal tracking-normal">{{ wibClock(step.message.sentAt) }}</span></p>
    <div class="mt-2 min-h-28">
      <details v-for="{ level, zones } in levels" :key="level" class="group border-b border-border last:border-0">
        <summary class="t-body flex min-h-14 list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
          <i class="size-3.5 shrink-0 rounded-[4px]" :style="{ background: waterFill(LEVELS[level].step) }" aria-hidden="true" />
          <span class="flex-1">{{ zones.length }} coast{{ zones.length === 1 ? '' : 's' }}, {{ CLASSES[LEVELS[level].step] }} expected</span>
          <span class="t-caption" lang="id">{{ LEVELS[level].name }}</span>
          <ChevronDown class="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <ul class="pb-4">
          <li v-for="(zone, i) in zones" :key="i" class="flex min-h-9 items-baseline justify-between gap-4 pl-6.5 text-[15px]">
            <span lang="id">{{ districtName(zone.district) }}</span>
            <span v-if="zone.arrivalAt" class="t-caption shrink-0 tabular-nums">{{ wibClock(zone.arrivalAt) }}</span>
          </li>
        </ul>
      </details>
    </div>
  </div>
</template>
