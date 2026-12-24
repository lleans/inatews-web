/* The "Fault lines" layer: where the faults run and of what kind each is, quiet under everything of ours.
   It never ties a quake to a fault. */

import type { FeatureCollection } from 'geojson'
import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, LayerSpecification, Map, MapMouseEvent } from 'maplibre-gl'
import type { LatLon } from '~/lib/geo'

/** The year is in the name because the file is cached for good: new data needs a new name. */
export const FAULTS_URL = '/data/faults-2024.geojson'

export type FaultKind = 'strike-slip' | 'thrust' | 'normal' | 'trench' | 'plate'
export interface Fault { kind: FaultKind, name?: string }
interface Style { legend: string, about: string, width: number, opacity: number, dash?: number[] }

/** A cool grey for all of them, so none looks like a depth step. */
export const FAULT_HUE = { light: '#5a6675', dark: '#98a3b3' }

/** Kind shows as dashes, in line widths. The trench is the heaviest line, plate boundaries the faintest. */
export const FAULT_STYLES: Record<FaultKind, Style> = {
  'trench': { legend: 'Trench', about: 'subduction trench', width: 2.2, opacity: 0.7 },
  'strike-slip': { legend: 'Strike-slip', about: 'strike-slip, sides slide past each other', width: 1.1, opacity: 0.7 },
  'thrust': { legend: 'Thrust', about: 'thrust, one side pushed up', width: 1.1, opacity: 0.7, dash: [4.5, 2.5] },
  'normal': { legend: 'Normal', about: 'normal, one side dropped', width: 1.1, opacity: 0.75, dash: [1.5, 1.5] },
  'plate': { legend: 'Plate', about: 'plate boundary', width: 1, opacity: 0.45, dash: [8, 3, 1.5, 3] },
}

export function faultNote({ kind, name }: Fault): { title: string, lines: string[] } {
  const { about } = FAULT_STYLES[kind]
  return name ? { title: name, lines: [about] } : { title: about.charAt(0).toUpperCase() + about.slice(1), lines: [] }
}

const KINDS = Object.keys(FAULT_STYLES) as FaultKind[]
const LINE_LAYERS = KINDS.map(kind => `faults-${kind}`)
const NOTHING: FilterSpecification = ['==', ['get', 'i'], -1]
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }
/** Thinner where a phone shows the whole country, thicker zoomed in. */
const widening = (width: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 3, width * 0.7, 5, width, 9, width * 1.8]

/** A glow under the pointed fault, then one layer a kind, the trench on top. */
export function faultLayers(hue: string): LayerSpecification[] {
  return [
    { id: 'faults-on', type: 'line', source: 'faults', filter: NOTHING, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': hue, 'line-width': 8, 'line-opacity': 0.4 } },
    ...KINDS.toReversed().map((kind): LayerSpecification => {
      const { width, opacity, dash } = FAULT_STYLES[kind]
      return { id: `faults-${kind}`, type: 'line', source: 'faults', filter: ['==', ['get', 'kind'], kind], paint: { 'line-color': hue, 'line-width': widening(width), 'line-opacity': opacity, ...(dash && { 'line-dasharray': dash }) } }
    }),
  ]
}

let file: Promise<FeatureCollection> | null = null

/** Each line gets a number, so that one without a name can be picked out. */
async function fetchFaults(): Promise<FeatureCollection> {
  const res = await fetch(FAULTS_URL)
  if (!res.ok) throw new Error(`Fault lines answered ${res.status}`)
  const all = await res.json() as FeatureCollection
  return { ...all, features: all.features.map((f, i) => ({ ...f, properties: { ...f.properties, i } })) }
}

export function createFaults(map: Map, note: { show: (at: LatLon, title: string, lines: string[]) => void, hide: () => void }) {
  let wanted = false
  let lit = NOTHING
  const fill = (data: FeatureCollection) => map.getSource<GeoJSONSource>('faults')?.setData(data)
  const light = (filter: FilterSpecification) => map.setFilter('faults-on', lit = filter)

  function clear() {
    note.hide()
    if (lit !== NOTHING) light(NOTHING)
  }
  map.on('movestart', clear) // a moving map shows no notes

  return {
    clear,
    /** Downloads the file the first time it is switched on. Rejects when that fails and it is still wanted. */
    async set(on: boolean) {
      wanted = on
      if (!on) {
        clear()
        return void fill(EMPTY)
      }
      file ??= fetchFaults().catch((e) => { file = null; throw e })
      try {
        const data = await file
        if (wanted) fill(data)
      } catch (e) {
        if (wanted) throw e
      }
    },
    /** Notes the line under the pointer, or within `reach` pixels of it, and lights all of that fault. */
    point({ point: { x, y }, lngLat }: MapMouseEvent, reach: number) {
      const within = (r: number) => map.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: LINE_LAYERS })[0]
      const hit = within(1) ?? within(reach) // the line right under the pointer before a neighbour
      if (!hit) return clear()
      const { kind, name, i } = hit.properties as Fault & { i: number }
      light(name ? ['==', ['get', 'name'], name] : ['==', ['get', 'i'], i])
      const { title, lines } = faultNote({ kind, name })
      note.show({ lat: lngLat.lat, lon: lngLat.lng }, title, lines)
    },
    /** A change of theme builds the layers anew. */
    dress: () => { map.setFilter('faults-on', lit) },
  }
}
