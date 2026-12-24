<script setup lang="ts">
import type { Quake, TsunamiGauge } from '~/types/api'
import { ChevronRight, TriangleAlert } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import BackLink from '~/components/BackLink.vue'
import MissingNote from '~/components/detail/parts/MissingNote.vue'
import SourceList from '~/components/detail/parts/SourceList.vue'
import ShrinkHeader from '~/components/ShrinkHeader.vue'
import SidePanel from '~/components/SidePanel.vue'
import EventWater from '~/components/tsunami/EventWater.vue'
import FrontControl from '~/components/tsunami/FrontControl.vue'
import GaugeList from '~/components/tsunami/GaugeList.vue'
import { useEventMap } from '~/components/tsunami/useEventMap'
import { useActiveWarning, useTsunamis } from '~/components/tsunami/useTsunamis'
import WarningBlock from '~/components/tsunami/WarningBlock.vue'
import WarningSteps from '~/components/tsunami/WarningSteps.vue'
import { Button } from '~/components/ui/button'
import { showQuake } from '~/composables/useMapOverlay'
import { usePageHead } from '~/composables/usePageHead'
import { useQuakes } from '~/composables/useQuakes'
import { formatMag, wibDate } from '~/lib/format'
import { BMKG_TSUNAMI } from '~/lib/links'
import { hasId } from '~/lib/quakeList'
import { gaugeKey, gaugesOf, openingStep, stateTag, stepsOf } from '~/lib/tsunami/events'
import { recordingOf } from '~/lib/tsunami/gauges'
import { placeName } from '~/lib/places'

definePageMeta({ key: route => `tsunami ${String(route.params.id)}` })
const id = String(useRoute().params.id)
const { events, failure, retry, find } = useTsunamis()
const { cut } = useQuakes()
/** BMKG's newest messages may not have reached this page. Then we do not know what BMKG has not said. */
const unheard = computed(() => cut.value || Boolean(failure.value))

const event = computed(() => find(id))
const active = computed(() => event.value?.state === 'active')
/** A warning in force that is not the event on this page, or whose details have not reached it. */
const warned = useActiveWarning()
const mine = computed(() => Boolean(warned.value && hasId(warned.value, id)))
const elsewhere = computed(() => Boolean(warned.value && event.value && !active.value && !event.value.messages.some(m => warned.value!.wibIds.includes(m.wibId))))
const steps = computed(() => (event.value ? stepsOf(event.value) : []))
const current = ref(0)
/** A new message moves the page along, unless the reader is looking at an older one. */
watch(() => steps.value.length, (now, before) => {
  const opening = openingStep(steps.value)
  if (!before || current.value >= before - 1) current.value = Math.max(0, opening)
}, { immediate: true })
const step = computed(() => steps.value[current.value] ?? null)
const gauges = computed<TsunamiGauge[]>(() => gaugesOf(steps.value))
const reported = computed(() => new Set(step.value?.gauges.map(gaugeKey)))

const picked = ref<string | null>(null)
const chosen = computed({
  get: () => picked.value ?? (gauges.value[0] ? gaugeKey(gauges.value[0]) : null),
  set: (key) => { picked.value = key },
})
const gauge = computed(() => gauges.value.find(g => gaugeKey(g) === chosen.value) ?? gauges.value[0] ?? null)

showQuake(computed<Quake | null>((before) => {
  const e = event.value
  if (!e) return null
  if (before && before.time === e.time && before.lat === e.lat && before.lon === e.lon && before.mag === e.mag) return before
  return {
    id: e.quakeId ?? e.id, bmgId: null, wibIds: e.messages.map(m => m.wibId), time: e.time, lat: e.lat, lon: e.lon, depth: e.depth, mag: e.mag,
    place: e.place, placeLang: e.placeLang, reviewed: null, phases: null, felt: null, tsunami: null, firstSeen: e.time, updatedAt: e.time,
  }
}))
const recording = computed(() => (event.value ? recordingOf(event.value, gauges.value, gauge.value) : null))
const { front, pointed, choose } = useEventMap(event, step, gauges, chosen, recording)

const FRONT = { what: '≈ First wave and its arrival times', from: 'our calculation from sea depths, NOAA ETOPO1 (Amante and Eakins 2009)', url: 'https://doi.org/10.7289/V5C8276M' }
const SOURCES = [
  { what: 'Warnings and gauge heights', from: 'BMKG', url: BMKG_TSUNAMI },
  { what: 'Sea height and warned coasts on the map, a model and not a measurement', from: 'BMKG', url: BMKG_TSUNAMI },
  { what: '≈ Sea under the print on BMKG’s map', from: 'filled by us from around it' },
  FRONT,
  { what: '≈ Tide taken out of the recording, short gaps joined', from: 'our calculation' },
  { what: 'Recorded sea level', from: 'Flanders Marine Institute (VLIZ); Intergovernmental Oceanographic Commission (IOC) (2026): Sea level station monitoring facility. DOI 10.14284/482', url: 'https://doi.org/10.14284/482' },
]
usePageHead(`/tsunami/${id}`, () => {
  const title = event.value ? `Tsunami, ${wibDate(event.value.time)}` : 'Tsunami'
  return { title, description: `${title}: BMKG’s messages, measured wave heights and sea level recordings. Unofficial.` }
})
</script>

<template>
  <SidePanel wide :back="active ? '/tsunami?list' : '/tsunami'">
    <ShrinkHeader ruled class="mb-3">
    <div class="flex items-start gap-1 px-5 pb-3 pt-3 lg:gap-2 lg:px-8 lg:pt-6">
      <div data-shrink="mark"><BackLink /></div>
      <div v-if="event" class="min-w-0 flex-1 pt-1.5">
        <div data-shrink="title" class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xl lg:text-2xl">
          <h1 class="font-semibold leading-tight tracking-tight">{{ wibDate(event.time) }}</h1>
          <span v-if="!active" class="rounded-full border border-border px-2.5 py-0.5 text-xs font-medium">{{ stateTag(event) }}</span>
        </div>
        <p data-shrink="rest" class="t-caption mt-1">
          <NuxtLink v-if="event.quakeId" :to="`/quake/${event.quakeId}`" class="group relative inline-flex items-center gap-1 text-foreground before:absolute before:-inset-2">
            Earthquake M{{ formatMag(event.mag) }}, {{ placeName(event.place) }}<ChevronRight class="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </NuxtLink>
          <template v-else>Earthquake M{{ formatMag(event.mag) }}, {{ placeName(event.place) }}</template>
        </p>
        <p data-shrink="rest" class="t-caption mt-1">Unofficial. For warnings, go to <a :href="BMKG_TSUNAMI" target="_blank" rel="noreferrer" class="relative text-foreground underline underline-offset-4 before:absolute before:-inset-2">BMKG</a>.</p>
      </div>
    </div>
    </ShrinkHeader>

    <NuxtLink v-if="elsewhere" to="/tsunami" class="mb-6 flex min-h-14 items-center gap-3 bg-hot-solid px-5 font-semibold text-white lg:px-8" role="alert"><TriangleAlert class="size-5" aria-hidden="true" />BMKG tsunami warning now</NuxtLink>

    <div v-if="!event" class="space-y-6 px-5 pb-8 lg:px-8">
      <WarningBlock v-if="warned" :headline="warned.tsunami!.headline" />
      <p v-if="events && mine" class="t-caption" role="status">{{ unheard ? 'We cannot reach BMKG’s messages now.' : 'No coasts or heights yet.' }}</p>
      <p v-else-if="!events && !failure" class="t-caption" role="status">Loading…</p>
      <div v-else role="alert">
        <h2 class="font-semibold">{{ events ? 'Tsunami not found' : 'The messages did not load' }}</h2>
        <p class="t-caption mt-1">For anything urgent, <a :href="BMKG_TSUNAMI" class="text-foreground underline underline-offset-4">check BMKG</a>.</p>
        <Button v-if="!events" class="mt-3" @click="retry">Try again</Button>
      </div>
    </div>

    <div v-else class="space-y-12 px-5 pb-12 lg:px-8">
      <WarningBlock v-if="active" :headline="event.messages[0]!.headline" />
      <!-- a warning in force: which coasts and when, before any picture of the water -->
      <section v-if="active">
        <h2 class="t-body mb-4 font-semibold">The warning</h2>
        <WarningSteps v-model="current" :steps="steps" />
      </section>
      <MissingNote v-if="event.state === 'unknown'">{{ unheard ? 'We cannot reach BMKG’s messages now.' : 'No closing message from BMKG.' }}</MissingNote>
      <EventWater v-model:pointed="pointed" :event="event" :gauges="gauges" :recorded="recording!" :unheard="unheard" @name="choose"><FrontControl v-if="front.available.value" :front="front" /></EventWater>
      <section v-if="gauges.length">
        <h2 class="t-body mb-2 font-semibold">Highest at each gauge</h2>
        <GaugeList v-model:pointed="pointed" :chosen="chosen" :gauges="gauges" :reported="reported" @choose="choose" />
      </section>
      <section v-if="!active">
        <h2 class="t-body mb-4 font-semibold">The warning</h2>
        <WarningSteps v-model="current" :steps="steps" />
      </section>
      <SourceList :sources="front.available.value ? SOURCES : SOURCES.filter(s => s !== FRONT)" />
    </div>
  </SidePanel>
</template>
