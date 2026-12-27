/* What the map should show besides the quakes. Pages and tabs say what they want here;
   QuakeMap.vue draws it, whenever it has loaded. Everything clears itself when the caller goes away. */

import type { Quake, Station } from '~/types/api'
import { computed, onScopeDispose, ref, shallowRef, toValue, watchEffect, type Component, type MaybeRefOrGetter } from 'vue'
import { loadStationHistory } from './useStationHistory'
import type { Area } from '~/lib/area'
import type { LatLon } from '~/lib/geo'
import type { MmiTone } from '~/lib/shaking'

export interface StationPin extends Omit<Station, 'name'> {
  title: string
  /** This quake at the station. */
  detail: string
  /** Distance and first wave, written on the line to the quake. */
  reach: string
  /** Filled when something was recorded here, hollow when it is only our estimate. */
  recorded: boolean
  tone: MmiTone
  /** Only at the station the first wave reached first: its name and time, and whether that time was recorded. */
  first?: { label: string, recorded: boolean }
}

/** The station whose history is open. */
export interface OpenStation extends LatLon { code: string, name: string }

export interface TrackPoint extends LatLon {
  title: string
  lines: string[]
  /** An analyst had checked it. */
  checked: boolean
}

/** A page that draws layers of its own: what stands in the map key, and in the map options. */
export interface MapPage {
  key: Component
  options: Component
  /** What the map should have in view, when it is more than the open quake. */
  frame?: LatLon[]
  /** It is about something long over, so the top bar must not say "Live". */
  past: string | null
}

const selected = shallowRef<Quake | null>(null)
const stations = shallowRef<StationPin[] | null>(null)
const opened = shallowRef<OpenStation | null>(null)
const track = shallowRef<TrackPoint[] | null>(null)
const page = shallowRef<MapPage | null>(null)
/** An area that is being looked at or changed; the reader's own waits meanwhile. */
const area = shallowRef<Area | null>(null)
/** The track point being pointed at, on the map or in the list beside it. */
const activePoint = ref<number | null>(null)
/** The station being pointed at, in a list or on the map, by code. */
const activeStation = ref<string | null>(null)

/** Read by QuakeMap.vue. */
export const useMapOverlay = () => ({
  selected, stations, opened, track, page, area, activePoint, activeStation,
  /** Stations, a track or a page's own layers, not the other quakes, are what the map is about. */
  busy: computed(() => Boolean(stations.value?.length || track.value || page.value)),
})

function show<T>(target: { value: T | null }, source: MaybeRefOrGetter<T | null>) {
  let mine: T | null = null
  watchEffect(() => { target.value = mine = toValue(source) })
  // from one event to the next, the new page has said what it wants before the old one goes
  onScopeDispose(() => { if (target.value === mine) target.value = null })
}

/** Give the map key and the map options over to a page's own layers. */
export const showPage = (own: MaybeRefOrGetter<MapPage | null>) => show(page, own)

/** Outline this area. */
export const showArea = (own: MaybeRefOrGetter<Area | null>) => show(area, own)

/** Ring this quake and bring it into view. */
export const showQuake = (quake: MaybeRefOrGetter<Quake | null>) => show(selected, quake)

/** Pin stations. Returns the one to highlight, by code. */
export function showStations(pins: MaybeRefOrGetter<StationPin[] | null>) {
  show(stations, pins)
  loadStationHistory()
  onScopeDispose(() => { activeStation.value = null })
  return { activeStation }
}

/** Mark the station whose history is open. */
export const showOpenStation = (station: MaybeRefOrGetter<OpenStation | null>) => show(opened, station)

/** Draw the path of a location, oldest point first. Returns the point to highlight, by index. */
export function showTrack(points: MaybeRefOrGetter<TrackPoint[] | null>) {
  show(track, points)
  onScopeDispose(() => { activePoint.value = null })
  return { activePoint }
}
