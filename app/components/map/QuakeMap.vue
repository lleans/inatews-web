<script setup lang="ts">
/* Decides what the map shows. Loaded after the list, so the map never holds up the news. */
import type { Quake } from '~/types/api'
import { useDebounceFn, useEventListener, usePreferredReducedMotion } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch, watchEffect } from 'vue'
import MapChips from './MapChips.vue'
import MapLegend from './MapLegend.vue'
import StationNote from './StationNote.vue'
import { useNewQuakes } from './useNewQuakes'
import { useAreaAlert } from '~/composables/useAreaAlert'
import { useFaults } from '~/composables/useFaults'
import { useFollow } from '~/composables/useFollow'
import { useMapHandle } from '~/composables/useMapHandle'
import { useMapOverlay } from '~/composables/useMapOverlay'
import { useMinute } from '~/composables/useNow'
import { useQuakeFilter } from '~/composables/useQuakeFilter'
import { useQuakes } from '~/composables/useQuakes'
import { useStationHistory } from '~/composables/useStationHistory'
import { onEscape } from '~/lib/escape'
import { mapPadding } from '~/lib/layout'
import { createQuakeMap, type QuakeMapHandle } from '~/lib/map/quakeMap'
import { hasId, isFar, sameQuake } from '~/lib/quakeList'
import { fading, STRONG } from '~/lib/replay'
import { WAVE_SECONDS, wavefront } from '~/lib/wavefront'

const host = useTemplateRef('host')
const map = useMapHandle()
const failed = ref(false)
const colorMode = useColorMode()
const theme = computed(() => (colorMode.value === 'light' ? 'light' : 'dark'))
const calm = usePreferredReducedMotion()
const age = (quake: Quake) => (Date.now() - Date.parse(quake.time)) / 1000
const { quakes } = useQuakes()
const { shown } = useQuakeFilter()
const route = useRoute()
const { selected, stations, opened, track, page, area, activePoint, activeStation, busy } = useMapOverlay()
const { alert } = useAreaAlert()
const { openStation } = useStationHistory()
const { on: faults, failed: faultsFailed } = useFaults()
const { following, offered, farAway, away } = useFollow()
const { landing, onMoved, onTouched, accept } = useNewQuakes(map, () => calm.value === 'reduce')

const padding = () => mapPadding(host.value!.clientWidth, host.value!.clientHeight, Boolean(selected.value))

async function load() {
  failed.value = false
  try {
    map.value = await createQuakeMap(host.value!, theme.value, padding(), {
      onMoved,
      onView: () => { settled.value += 1 },
      onQuake: id => navigateTo(`/quake/${id}`),
      onStation: (code) => { activeStation.value = code },
      onStationClick: openStation,
      onTrackPoint: (i) => { activePoint.value = i },
    })
  } catch (e) {
    console.error(e)
    failed.value = true
  }
}

/** Runs once the map has loaded, and again whenever the source changes. */
function draw<T>(source: () => T, apply: (value: T, map: QuakeMapHandle) => void) {
  watch([map, source] as const, ([ready]) => { if (ready) apply(source(), ready) })
}

watch(theme, next => map.value?.setTheme(next))
const minute = useMinute()
draw(() => ({ list: landing.value ? shown.value.filter(q => !hasId(q, landing.value!)) : shown.value, now: minute.value }), ({ list, now }, map) => map.setQuakes(list, now))
draw(() => faults.value, (on, map) => {
  if (on) faultsFailed.value = false
  map.setFaults(on).catch((e) => {
    console.error(e)
    faultsFailed.value = true
    faults.value = false
  })
})
const newest = computed(() => {
  if (landing.value) return null
  const quake = following.value ?? quakes.value[0]
  // not beside another quake that is being read about: two rings would compete
  return quake && !busy.value && (!selected.value || sameQuake(selected.value, quake)) ? quake : null
})
draw(() => newest.value, (quake, map) => map.setNewest(quake, Boolean(quake) && (quake === following.value || age(quake!) < WAVE_SECONDS)))
draw(() => selected.value, (quake, map) => {
  map.setPadding(padding())
  map.setSelected(quake)
})
draw(() => page.value?.frame ?? [], (places, map) => map.frame(places))
draw(() => stations.value, (pins, map) => map.setStations(pins, selected.value))
draw(() => opened.value, (station, map) => map.setOpenStation(station))
draw(() => track.value, (points, map) => map.setTrack(points))
draw(() => busy.value, (on, map) => map.dim(on))
draw(() => activePoint.value, (i, map) => map.pointAtTrack(i === null ? null : track.value?.[i] ?? null, i))
const pin = computed(() => stations.value?.find(s => s.code === activeStation.value) ?? null)
/** Filled by StationNote, carried by the map's popup. */
const stationNote = document.createElement('div')
draw(() => pin.value, (at, map) => map.pointAtStation(at, stationNote))
draw(() => area.value ?? alert.value?.area ?? null, (area, map) => map.setArea(area))

/* ----- what is out of sight: on the live view only ----- */

const settled = ref(0) // counts the camera's stops
const farthest = computed(() => shown.value.filter(isFar).sort((a, b) => (b.mag ?? 0) - (a.mag ?? 0))[0] ?? null)
watchEffect(() => {
  const free = settled.value >= 0 && route.path === '/' && !following.value && map.value
  const direction = free && farthest.value ? free.direction(farthest.value) : null
  farAway.value = direction === null ? null : { quake: farthest.value!, direction }
  away.value = Boolean(free && free.isAway())
})

/* ----- the waves where they are now: on the page of a recent quake, and on the live view after a strong one ----- */

const spreading = ref(false)
const source = computed(() => {
  if (following.value || busy.value) return null
  if (selected.value) return quakes.value.find(q => hasId(q, selected.value!.id)) ?? null
  const quake = quakes.value[0]
  return quake && (quake.mag ?? 0) >= STRONG && offered.value?.id !== quake.id ? quake : null
})
const radii = computed(() => (source.value && age(source.value) < WAVE_SECONDS ? wavefront(source.value.depth) : null))
let timer: ReturnType<typeof setTimeout> | undefined

// Rings start at the source and catch up with the real time in about a second, then follow it.
function spread(quake: Quake, map: QuakeMapHandle, started: number) {
  const seconds = Math.max(0, age(quake))
  spreading.value = seconds < WAVE_SECONDS
  if (!spreading.value) return map.setWaves(null)
  const t = calm.value === 'reduce' ? 1 : Math.min(1, (performance.now() - started) / 1400)
  const grown = 1 - (1 - t) ** 3
  const { p, s } = radii.value!(seconds)
  map.setWaves({ lat: quake.lat, lon: quake.lon, p: p * grown, s: s * grown, strength: fading(seconds), fast: false })
  // once caught up, a ring moves about 2 pixels a second
  timer = setTimeout(spread, t < 1 ? 33 : 250, quake, map, started)
}
watch([map, () => source.value?.id, radii], ([ready]) => {
  clearTimeout(timer)
  spreading.value = false
  if (ready && source.value && radii.value) spread(source.value, ready, performance.now())
  else if (!following.value) ready?.setWaves(null)
})

onMounted(load)
onEscape('over', () => map.value?.closeNote() ?? false)
useEventListener(host, ['pointerdown', 'wheel', 'keydown'], onTouched, { passive: true })
// once, when the window has its new size
useEventListener('resize', useDebounceFn(() => {
  map.value?.setPadding(padding())
  if (!following.value) map.value?.arrange()
}, 200))
onBeforeUnmount(() => {
  clearTimeout(timer)
  map.value?.remove()
  map.value = null
})
</script>

<template>
  <div class="absolute inset-0">
    <div ref="host" class="quake-map h-full w-full" :data-path="Boolean(track)" role="region" aria-label="Map of the earthquakes in the list" />
    <MapLegend v-if="map" :faults="faults" :waves="spreading || Boolean(following)" :path="Boolean(track)" />
    <Teleport :to="stationNote"><StationNote v-if="pin" :pin="pin" /></Teleport>
    <MapChips :class="track && 'mt-6'" @accept="accept" @far="map!.moveTo(farAway!.quake, 5.4)" @home="map!.goHome()" />
    <div v-if="failed" class="absolute inset-x-0 top-24 flex justify-center px-4 side:right-[calc(min(50%,420px)+2rem)]">
      <p class="surface flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-xs">
        The map did not load. The list still works.
        <button type="button" class="rounded-full bg-primary px-3 py-1.5 font-medium text-primary-foreground" @click="load">Try again</button>
      </p>
    </div>
  </div>
</template>

<style>
@reference "~/assets/css/main.css";

.quake-map.maplibregl-map { position: absolute; font: inherit; background: light-dark(#dfe5e8, #070809); } /* the sea, beyond the poles */
.quake-map .maplibregl-canvas { outline-offset: -3px; }
.quake-map .maplibregl-ctrl-top-left { top: calc(env(safe-area-inset-top) + 60px); left: 6px; }
.quake-map .maplibregl-ctrl-scale { @apply rounded-b-sm border-foreground bg-card/80 text-[11px] text-foreground; }
.quake-map[data-path='false'] .maplibregl-ctrl-scale { display: none; }

.map-note .maplibregl-popup-content { @apply squircle rounded-xl border border-border bg-popover px-3.5 py-2 text-[11px] leading-relaxed text-muted-foreground shadow-xl; }
.map-note .maplibregl-popup-content strong { @apply block text-xs font-semibold text-foreground; }
.map-note .maplibregl-popup-tip { display: none; }
.map-note { pointer-events: none; z-index: 4; } /* above the marks of a track */

/* The newest quake: a ring that closes in on it, and ripples (after Inspira UI's Ripple) while its waves are spreading.
   The ripples are drawn at their largest and scaled down: a small ring that is scaled up turns thick and blurred. */
.newest-mark { width: var(--size); height: var(--size); pointer-events: none; }
.newest-mark b { position: absolute; inset: 0; border: 2px solid var(--foreground); border-radius: 50%; animation: newest-in 0.6s var(--ease-entrance); }
.newest-mark i { position: absolute; inset: calc(var(--size) * -1.2); border: 1.5px solid var(--foreground); border-radius: 50%; opacity: 0; }
.newest-mark[data-rippling='true'] i { animation: ripple 2.7s var(--ease-entrance) infinite; }
.newest-mark i:nth-child(3) { animation-delay: 0.9s !important; }
.newest-mark i:nth-child(4) { animation-delay: 1.8s !important; }
@keyframes newest-in { from { transform: scale(3); opacity: 0; } }
@keyframes ripple { from { transform: scale(0.294); opacity: 0.8; } to { transform: scale(1); opacity: 0; } }

/* A station singled out: a diamond over its pin and a label that never goes. The first one is hollow while its time is our estimate. */
.station-mark { --tone: var(--foreground); width: 0; height: 0; z-index: 3; pointer-events: none; }
.station-mark[data-kind='first'] { --tone: var(--first); }
.station-mark i { position: absolute; width: 14px; height: 14px; margin: -7px; rotate: 45deg; border: 2px solid var(--card); border-radius: 2px; background: var(--tone); box-shadow: 0 0 0 1px var(--tone); animation: track-in 0.35s var(--ease-spring); }
.station-mark span { @apply absolute whitespace-nowrap rounded-full border bg-card px-2 py-px text-[12px] font-semibold tabular-nums; border-color: var(--tone); color: var(--foreground); translate: var(--x) var(--y); transition: opacity 0.25s; }
.station-mark[data-recorded='false'] i { background: var(--card); border-color: var(--tone); box-shadow: 0 0 0 1.5px var(--card); }
.station-mark:not([data-side]) span { opacity: 0; }
.station-mark[data-side='right'] span { --x: 13px; --y: -50%; }
.station-mark[data-side='left'] span { --x: calc(-100% - 13px); --y: -50%; }
.station-mark[data-side='above'] span { --x: -50%; --y: calc(-100% - 13px); }
.station-mark[data-side='below'] span { --x: -50%; --y: 13px; }

.track-mark { display: grid; place-items: center; width: 24px; height: 24px; }
.track-dot { width: 9px; height: 9px; border-radius: 50%; border: 2px solid var(--foreground); background: var(--background); transition: transform 0.2s var(--ease-spring); animation: track-in 0.35s var(--ease-spring) backwards; }
.track-mark[data-checked='true'] .track-dot { background: var(--foreground); }
.track-mark[data-end='true'] .track-dot { width: 15px; height: 15px; }
.track-mark[data-on='true'] .track-dot, .track-mark:hover .track-dot { transform: scale(1.4); }
.track-name { @apply absolute whitespace-nowrap rounded-full bg-foreground px-2 py-0.5 text-[11px] font-medium text-background; }
.track-name[data-side='right'] { left: 100%; }
.track-name[data-side='left'] { right: 100%; }
.track-name[data-side='above'] { bottom: 100%; }
.track-name[data-side='below'] { top: 100%; }
@keyframes track-in { from { transform: scale(0); } }
</style>
