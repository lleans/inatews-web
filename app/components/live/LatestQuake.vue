<script setup lang="ts">
/* Where, how strong, tsunami or not: the five-second answer. */
import type { Quake } from '~/types/api'
import { ChevronRight } from '@lucide/vue'
import { computed } from 'vue'
import Magnitude from '~/components/Magnitude.vue'
import ShrinkHeader from '~/components/ShrinkHeader.vue'
import TsunamiLine from '~/components/TsunamiLine.vue'
import { useArrivals } from '~/composables/useArrivals'
import { useNow } from '~/composables/useNow'
import { formatDepth, magWord, since, wibClock } from '~/lib/format'
import { placeLang, placeName } from '~/lib/places'

const { quake, notable, latest } = defineProps<{
  quake: Quake
  notable: boolean
  /** No other of its kind has followed. One that leads for its tsunami warning need not be the latest. */
  latest: boolean
}>()
const now = useNow()
const { newcomer, revised } = useArrivals()
const isNew = computed(() => newcomer.value?.id === quake.id)
const label = computed(() => (!latest ? null : notable ? 'Latest strong or felt earthquake' : 'Latest earthquake'))
</script>

<template>
  <ShrinkHeader phone>
    <section class="px-4 pb-1 pt-4 lg:px-5 lg:pt-5" :aria-label="label ?? 'Earthquake'">
      <Transition name="arrive" mode="out-in">
        <NuxtLink :key="quake.id" :to="`/quake/${quake.id}`" class="group -mx-2 -mt-2 flex items-center gap-4 rounded-xl p-2 transition-colors hover:bg-foreground/5">
          <div data-shrink="figure" class="grid shrink-0"><Magnitude :mag="quake.mag" size="big" /></div>
          <div class="min-w-0 flex-1">
            <p v-if="isNew || label" data-shrink="rest" class="eyebrow flex items-center gap-1.5">
              <span v-if="isNew" class="rounded-full bg-foreground px-1.5 py-px font-semibold text-background">New</span>
              {{ label }}
            </p>
            <h2 data-shrink="title" class="text-lg font-semibold leading-tight tracking-tight text-pretty" :lang="placeLang(quake)">{{ placeName(quake.place) }}</h2>
            <p data-shrink="rest" class="mt-0.5 text-[13px] text-muted-foreground">
              <span class="font-medium text-foreground tabular-nums">{{ since(quake.time, now) }}</span>
              · {{ wibClock(quake.time) }} WIB
            </p>
            <p data-shrink="rest" class="text-[13px] text-muted-foreground">{{ magWord(quake.mag) }}, {{ formatDepth(quake.depth) }}</p>
          </div>
          <div data-shrink="mark"><ChevronRight class="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></div>
        </NuxtLink>
      </Transition>
    </section>
  </ShrinkHeader>
  <div class="px-4 pb-4 lg:px-5 lg:pb-5">
    <p v-if="revised[quake.id]" class="mb-3 text-[13px] font-medium text-warm" role="status">{{ revised[quake.id] }}</p>
    <TsunamiLine :quake="quake" />
  </div>
</template>

<style scoped>
.arrive-enter-active { transition: transform 0.5s var(--ease-entrance), opacity 0.3s; }
.arrive-leave-active { transition: opacity 0.12s; }
.arrive-enter-from { opacity: 0; transform: translateY(-14px); }
.arrive-leave-to { opacity: 0; }
</style>
