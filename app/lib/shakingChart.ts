/* The Shaking tab's map pins, its distance and acceleration chart, and its table of readings. */

import type { StationShaking } from '~/types/api'
import type { StationPin } from '~/composables/useMapOverlay'
import { haversine, type LatLon } from './geo'
import { travelTimes } from './seismo/travelTimes'
import { formatGal, mmiLabel, mmiTone, peakGal } from './shaking'
import { reach } from './stationList'

const strength = (s: StationShaking) => `${formatGal(peakGal(s))} gal`
const level = (s: StationShaking) => (s.mmi ? `MMI ${mmiLabel(s.mmi)}` : 'MMI not given')

export const describeReading = (s: StationShaking) =>
  `${s.name} (${s.code}): ${[strength(s), s.km === null ? '' : `${Math.round(s.km)} km from the source`, level(s)].filter(Boolean).join(' · ')}`

/** The wave times are our estimate: this list has none. */
export const shakingPins = (shaking: StationShaking[], quake: LatLon & { depth: number | null }): StationPin[] => shaking.map((s) => {
  const km = s.km ?? haversine(quake, s)
  return {
    code: s.code, lat: s.lat, lon: s.lon, title: `${s.name} (${s.code})`, detail: s.mmi ? `MMI ${mmiLabel(s.mmi)} here · ${strength(s)}` : `${strength(s)} here`,
    reach: reach(km, travelTimes(km, quake.depth).p, false),
    recorded: true, tone: mmiTone(s.mmi ?? 0),
  }
})

/* ----- the chart: both scales logarithmic ----- */

export interface ChartPoint { station: StationShaking, km: number, gal: number }

/** Stations that can be placed on log scales, nearest first. */
export const chartPoints = (shaking: StationShaking[]): ChartPoint[] => shaking
  .flatMap((station) => {
    const gal = peakGal(station)
    return station.km && gal ? [{ station, km: station.km, gal }] : []
  })
  .sort((a, b) => a.km - b.km)

export interface Domain { x: [number, number], y: [number, number] }

export function chartDomain(points: ChartPoint[]): Domain {
  const km = points.map(p => p.km)
  const gal = points.map(p => p.gal)
  return {
    x: [Math.min(...km) / 1.15, Math.max(...km) * 1.15],
    y: [10 ** Math.floor(Math.log10(Math.min(...gal))), 10 ** Math.ceil(Math.log10(Math.max(...gal) * 1.2))],
  }
}

/** Where `value` sits between `from` and `to` pixels on a log scale over `domain`. */
export const logPlace = (value: number, [lo, hi]: [number, number], from: number, to: number) =>
  from + (Math.log(value / lo) / Math.log(hi / lo)) * (to - from)

export const distanceTicks = ([lo, hi]: [number, number]) => [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000].filter(t => t >= lo && t <= hi)

/** One tick per power of ten. */
export function galTicks([lo, hi]: [number, number]): number[] {
  const first = Math.round(Math.log10(lo))
  return Array.from({ length: Math.round(Math.log10(hi)) - first + 1 }, (_, i) => Number((10 ** (first + i)).toPrecision(1)))
}

/* ----- the table ----- */

export const COLUMNS = [
  { key: 'name', label: 'Station', value: (s: StationShaking) => s.name },
  { key: 'km', label: 'km', value: (s: StationShaking) => s.km },
  { key: 'mmi', label: 'MMI', value: (s: StationShaking) => s.mmi },
  { key: 'peak', label: 'Peak', value: peakGal },
  { key: 'ew', label: 'E–W', value: (s: StationShaking) => s.pgaEw },
  { key: 'ns', label: 'N–S', value: (s: StationShaking) => s.pgaNs },
  { key: 'ud', label: 'U–D', value: (s: StationShaking) => s.pgaUd },
  { key: 'site', label: 'Site', value: (s: StationShaking) => s.site },
] as const

export type SortKey = typeof COLUMNS[number]['key']
export interface Sort { key: SortKey, ascending: boolean }

/** A second click turns the order round; names and distances start from the top of the alphabet or the nearest. */
export const nextSort = (sort: Sort, key: SortKey): Sort =>
  ({ key, ascending: sort.key === key ? !sort.ascending : key === 'name' || key === 'km' })

export function sortReadings(shaking: StationShaking[], { key, ascending }: Sort): StationShaking[] {
  const { value } = COLUMNS.find(c => c.key === key)!
  return [...shaking].sort((a, b) => {
    const [x, y] = [value(a), value(b)]
    const order = typeof x === 'string' || typeof y === 'string' ? String(x ?? '').localeCompare(String(y ?? '')) : (x ?? 0) - (y ?? 0)
    return ascending ? order : -order
  })
}
