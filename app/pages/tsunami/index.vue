<script setup lang="ts">
/* Whether there is a warning now, and the past tsunamis. While one is active, this page opens it. */
import type { TsunamiEvent } from '~/types/api'
import { ChevronRight, TriangleAlert, Waves } from '@lucide/vue'
import { computed, useTemplateRef, watch } from 'vue'
import ShrinkHeader from '~/components/ShrinkHeader.vue'
import SidePanel from '~/components/SidePanel.vue'
import SectionNav from '~/components/tsunami/SectionNav.vue'
import { useActiveWarning, useTsunamis } from '~/components/tsunami/useTsunamis'
import WarningBlock from '~/components/tsunami/WarningBlock.vue'
import { Button } from '~/components/ui/button'
import { useMinute } from '~/composables/useNow'
import { useSwipe } from '~/composables/useSwipe'
import { usePageHead } from '~/composables/usePageHead'
import { PAGES } from '~/lib/seo'
import { useQuakes } from '~/composables/useQuakes'
import { formatMag, wibDate } from '~/lib/format'
import { BMKG_TSUNAMI } from '~/lib/links'
import { gaugesOf, stateTag, stepsOf } from '~/lib/tsunami/events'
import { waterFill } from '~/lib/tsunami/water'
import { gaugeName } from '~/lib/tsunami/words'
import { placeName } from '~/lib/places'

const { events, failure, retry } = useTsunamis()
const warned = useActiveWarning()
const route = useRoute()
const { phase, state } = useQuakes()
/** Then silence says nothing. */
const cut = computed(() => state.value !== 'live' && state.value !== 'connecting')
const active = computed(() => events.value?.find(e => e.state === 'active') ?? null)
/** A warning whose end we never saw. For three days nobody should read that as "no warning". */
const minute = useMinute()
const open = computed(() => events.value?.find(e => e.state === 'unknown' && minute.value - Date.parse(e.time) < 72 * 3600e3) ?? null)
/** `?list` is the way back here from an active event. */
watch(active, (event) => { if (event && !('list' in route.query)) navigateTo(`/tsunami/${event.id}`, { replace: true }) }, { immediate: true })

const rows = computed(() => (events.value ?? []).filter(e => e !== active.value).map((event: TsunamiEvent) => ({ event, highest: gaugesOf(stepsOf(event))[0] ?? null })))
const most = computed(() => Math.max(1, ...rows.value.map(r => r.highest?.height ?? 0)))

useSwipe(useTemplateRef<HTMLElement>('body'), way => way === -1, () => navigateTo('/'))

usePageHead('/tsunami', PAGES['/tsunami'])
</script>

<template>
  <SidePanel>
    <SectionNav here="tsunami" />
    <div ref="body" class="min-h-[calc(var(--showing,0px)-5rem)] touch-pan-y">
    <h1 class="sr-only">Tsunamis</h1>
    <!-- on a phone the answer stays in view -->
    <ShrinkHeader v-if="!active" phone ruled>
      <div class="px-5 pb-3 pt-5 lg:px-6">
        <div data-shrink="title" class="text-lg">
          <!-- the live list hears of a warning a little earlier than the list of events -->
          <p v-if="warned" class="flex items-center gap-2.5 font-semibold tracking-tight text-hot" role="alert"><TriangleAlert class="size-5 shrink-0" aria-hidden="true" />BMKG has issued a tsunami warning</p>
          <p v-else-if="failure || cut" class="font-semibold tracking-tight" role="alert">We cannot reach BMKG’s messages now</p>
          <p v-else-if="open" class="font-semibold tracking-tight">Last warning not closed by BMKG</p>
          <p v-else-if="events && phase === 'ready' && state === 'live'" class="flex items-center gap-2.5 font-semibold tracking-tight"><Waves class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />No tsunami warning now</p>
          <p v-else class="t-caption" role="status">Loading…</p>
        </div>
        <p data-shrink="rest" class="t-caption mt-1.5">{{ open && !warned && !failure && !cut ? `${wibDate(open.time)}. ` : '' }}Unofficial. For warnings, go to <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="relative text-foreground underline underline-offset-4 before:absolute before:-inset-2">BMKG</a>.</p>
      </div>
    </ShrinkHeader>
    <div class="space-y-8 px-5 pb-10 pt-5 lg:px-6">
      <WarningBlock v-if="active" :headline="active.messages[0]!.headline" />
      <Button v-if="failure && !events" class="mt-4" @click="retry">Try again</Button>
      <NuxtLink v-if="active" :to="`/tsunami/${active.id}`" class="flex h-12 items-center justify-center rounded-full border border-border font-semibold transition-colors hover:bg-foreground/5">See the event</NuxtLink>

      <section v-if="rows.length">
        <h2 class="t-caption mb-2">{{ open ? 'Events' : 'Past events' }}</h2>
        <ol class="-mx-3">
          <li v-for="{ event, highest } in rows" :key="event.id">
            <NuxtLink :to="`/tsunami/${event.id}`" class="group flex items-center gap-4 rounded-xl px-3 py-4 transition-colors hover:bg-foreground/5">
              <!-- the highest gauge, all rows to one scale -->
              <span class="relative h-14 w-3 shrink-0 overflow-hidden rounded-[4px] bg-muted" aria-hidden="true"><i class="absolute inset-x-0 bottom-0 rounded-t-[4px]" :style="{ height: `${((highest?.height ?? 0) / most) * 100}%`, background: waterFill(1) }" /></span>
              <span class="min-w-0 flex-1">
                <span class="block text-base font-semibold tracking-tight">{{ wibDate(event.time) }}</span>
                <span v-if="event.state === 'unknown'" class="t-caption block">{{ stateTag(event) }}</span>
                <span class="t-caption mt-0.5 block text-pretty">M{{ formatMag(event.mag) }}, {{ placeName(event.place) }}</span>
              </span>
              <span v-if="highest" class="shrink-0 text-right">
                <span class="block text-lg font-semibold tabular-nums">{{ highest.height.toFixed(2) }} m</span>
                <span class="t-caption block max-w-24 truncate">{{ gaugeName(highest.name).split(',')[0] }}</span>
              </span>
              <ChevronRight class="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </NuxtLink>
          </li>
        </ol>
      </section>
    </div>
    </div>
  </SidePanel>
</template>
