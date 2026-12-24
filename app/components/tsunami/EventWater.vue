<script setup lang="ts">
/* First how high BMKG says the sea rose, in words. Then a recording, played in the picture and the graph together:
   both always show the same gauge. */
import type { TsunamiEvent, TsunamiGauge } from '~/types/api'
import { useElementVisibility, useIntervalFn, useDocumentVisibility } from '@vueuse/core'
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import MissingNote from '~/components/detail/parts/MissingNote.vue'
import EstimateMark from '~/components/EstimateMark.vue'
import PlaceLink from '~/components/PlaceLink.vue'
import { Button } from '~/components/ui/button'
import { nameSources } from '~/composables/useSources'
import { byTab } from '~/lib/focus'
import { wibClock } from '~/lib/format'
import { gaugeKey } from '~/lib/tsunami/events'
import { loadLevel, openGaugeAt, type Recording } from '~/lib/tsunami/gauges'
import { levelAt, type Reading } from '~/lib/tsunami/seaLevel'
import { gaugeName } from '~/lib/tsunami/words'
import SeaLevelChart from './SeaLevelChart.vue'
import WaterPicture from './WaterPicture.vue'

const { event, gauges, recorded, unheard } = defineProps<{
  event: TsunamiEvent
  gauges: TsunamiGauge[]
  recorded: Recording
  /** BMKG's newest messages may not have reached this page. */
  unheard: boolean
}>()
const emit = defineEmits<{ name: [key: string] }>()
/** On the map: the recording's gauge, while its heading or chart is pointed at. */
const pointed = defineModel<string | null>('pointed', { required: true })
function leave() {
  if (pointed.value === recorded.key) pointed.value = null
}
/** A finger points at nothing, so its tap keeps the name. */
function tap(e: MouseEvent) {
  if (e instanceof PointerEvent && e.pointerType === 'touch') emit('name', recorded.key)
}

const quakeAt = computed(() => Date.parse(event.time))
/** Named at the top, whatever else the reader points at or chooses. */
const highest = computed(() => gauges[0] ?? null)
/** Few recordings are public, so the one shown is not always the highest gauge's. Then it says so. */
const other = computed(() => !highest.value || recorded.key !== gaugeKey(highest.value))
const note = computed(() => {
  if (!other.value || (highest.value && openGaugeAt(highest.value))) return null
  return `${recorded.own ? 'Public' : 'Nearest public'} recording, ${Math.round(recorded.km).toLocaleString('en')} km away`
})

/** IOC gives its gauges' places more exactly than BMKG. */
const spot = computed(() => highest.value && (openGaugeAt(highest.value) ?? highest.value))

const place = useTemplateRef('place')
const visible = useElementVisibility(place)
const readings = shallowRef<Reading[] | null>(null)
const failed = ref(false)
const moment = ref<number | null>(null)
let asked = 0

async function load() {
  const mine = ++asked
  failed.value = false
  try {
    const next = await loadLevel(recorded.gauge, quakeAt.value, event.state === 'active')
    if (mine === asked) readings.value = next
  } catch {
    if (mine === asked) failed.value = true
  }
}
const wanted = ref(false)
watch(visible, (now) => { if (now) wanted.value = true }, { immediate: true })
watch([wanted, () => recorded.gauge.code, quakeAt, () => event.state === 'active'], ([now]) => {
  readings.value = null
  moment.value = null
  if (now) load()
}, { immediate: true })
// a warning in force: the newest readings, at most once a minute and only while someone looks
const shown = useDocumentVisibility()
useIntervalFn(() => { if (event.state === 'active' && visible.value && shown.value === 'visible') load() }, 60e3)

nameSources(() => (readings.value?.length ? [{ name: 'IOC', url: 'https://www.ioc-sealevelmonitoring.org' }] : []))

const after = computed(() => (readings.value ?? []).filter(r => r.at >= quakeAt.value))
const silent = computed(() => failed.value || (readings.value !== null && after.value.length < 2))
/** Its highest water, which the picture shows at rest. */
const peak = computed(() => after.value.reduce<Reading | null>((best, r) => (best && best.level >= r.level ? best : r), null))
const range = computed(() => ({ lowest: Math.min(0, ...after.value.map(r => r.level)), highest: peak.value?.level ?? 0 }))
const level = computed(() => (moment.value === null || !readings.value ? peak.value?.level ?? null : levelAt(readings.value, moment.value)))
/** The last level known, so that a silent minute does not empty the picture. */
const drawn = ref(0)
watch(level, (next) => { if (next !== null) drawn.value = next }, { immediate: true })
const figure = computed(() => (level.value === null ? '–' : `${level.value <= -0.005 ? '−' : '+'}${Math.abs(level.value).toFixed(2)} m`))
const when = computed(() => {
  if (moment.value !== null) return `at ${wibClock(moment.value)}${level.value === null ? ', no reading' : ''}`
  return peak.value ? `highest here, at ${wibClock(peak.value.at)}` : ''
})
</script>

<template>
  <div class="space-y-12">
    <section v-if="highest">
      <h2 class="t-body font-semibold">Highest gauge</h2>
      <div class="mt-2 flex items-end justify-between gap-6">
        <p class="shrink-0 text-[52px] font-semibold leading-none tracking-tight tabular-nums lg:text-[68px]">{{ highest.height.toFixed(2) }} m</p>
        <p class="t-caption max-w-40 pb-1 text-right lg:pb-2">At the gauge, not on land</p>
      </div>
      <p class="t-body mt-3"><span lang="id">{{ gaugeName(highest.name) }}</span>{{ highest.at ? `, ${wibClock(highest.at)} WIB` : '' }}</p>
      <PlaceLink v-if="spot" :at="spot" class="mt-1" />
      <WaterPicture v-if="silent" class="mt-4" :level="highest.height" :highest="highest.height" />
    </section>
    <MissingNote v-else>{{ event.state !== 'active' ? 'No gauge reported a height.' : unheard ? 'We cannot reach BMKG’s messages now.' : 'No gauge has reported yet.' }}</MissingNote>

    <p v-if="event.state === 'active'" class="t-body font-medium">Calm water at a gauge does not mean the coast is safe.</p>

    <!-- while it loads, the room of the recording -->
    <section ref="place" :class="!readings && !failed && 'min-h-[440px] lg:min-h-[500px]'" @pointerenter="pointed = recorded.key" @pointerleave="leave" @focusin="byTab() && (pointed = recorded.key)" @focusout="leave" @click="tap">
      <SeaLevelChart v-if="after.length > 1" v-model="moment" :readings="readings!" :quake-at="quakeAt" :name="recorded.name" :note="note">
        <div class="relative mb-8">
          <WaterPicture :level="drawn" :lowest="range.lowest" :highest="range.highest" />
          <div class="pointer-events-none absolute left-4 top-3 max-w-[56%] lg:left-5 lg:top-4">
            <p class="t-figure"><EstimateMark v-if="level !== null" class="pointer-events-auto mr-1.5" why="Recorded by the gauge. We took the tide out ourselves." />{{ figure }}</p>
            <p class="t-caption mt-1 tabular-nums">{{ when }}</p>
          </div>
        </div>
      </SeaLevelChart>
      <template v-else>
        <h2 class="t-body mb-4 font-semibold">Recorded sea level <span class="t-caption block font-normal" lang="id">{{ recorded.name }}</span><span v-if="note" class="t-caption block font-normal">{{ note }}</span></h2>
        <p v-if="failed" class="t-caption flex flex-wrap items-center gap-3" role="status">The gauge network does not answer. <Button variant="outline" @click="load">Try again</Button></p>
        <MissingNote v-else-if="readings">This gauge sent nothing at the time.</MissingNote>
        <p v-else class="t-caption" role="status">Loading…</p>
      </template>
      <!-- the highest gauge has its place at the top -->
      <PlaceLink v-if="other" :at="recorded.gauge" class="mt-3" />
    </section>

    <slot />
  </div>
</template>
