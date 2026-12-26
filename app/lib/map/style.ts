/* The map's look: OpenFreeMap's Positron reduced to coasts, borders and place names, recoloured
   to the page's tokens, with our own layers on top. Roads and buildings say nothing about quakes. */

import type { ExpressionSpecification, GeoJSONSourceSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { AGES } from '~/lib/age'
import { DEPTH_BANDS } from '~/lib/depth'
import { FAULT_HUE, faultLayers } from './faults'
import { dashes, FAINT, LINE_WIDTH } from './links'

const BASE = 'https://tiles.openfreemap.org/styles/positron'
const FONT = ['Noto Sans Regular']

export type Theme = 'light' | 'dark'

/** The first station's own colour, also --first in main.css. Checked against the depth steps, red and the faults' grey for colour blindness. */
const FIRST_HUE = { light: '#8b3ff0', dark: '#a970ff' }

const PALETTE = {
  light: { sea: '#dfe5e8', land: '#fbfbfa', border: '#b9bec2', text: '#4d5358', water: '#6f8190', halo: '#ffffff', ink: '#18181b', edge: '#ffffff', s: DEPTH_BANDS.shallow.light, first: FIRST_HUE.light },
  dark: { sea: '#070809', land: '#1f2124', border: '#4a4d52', text: '#a9adb3', water: '#6b7480', halo: '#0a0a0b', ink: '#fafafa', edge: '#0b0b0c', s: DEPTH_BANDS.shallow.dark, first: FIRST_HUE.dark },
} as const

export const SOURCES = ['faults', 'area', 'waves', 'first', 'links', 'quakes', 'stations', 'track', 'selected', 'times'] as const
export type SourceId = typeof SOURCES[number]

const empty: GeoJSONSourceSpecification = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }

/** Quakes shrink as the map zooms out, so a phone's view of the whole country stays readable. */
const DOT_SCALE = [[3, 0.55], [4.5, 0.85], [6, 1], [9, 1.4]] as const
export function dotScale(zoom: number): number {
  const next = DOT_SCALE.findIndex(([z]) => z > zoom)
  if (next === 0) return DOT_SCALE[0][1]
  if (next < 0) return DOT_SCALE.at(-1)![1]
  const [[z0, a], [z1, b]] = [DOT_SCALE[next - 1]!, DOT_SCALE[next]!]
  return a + ((zoom - z0) / (z1 - z0)) * (b - a)
}
const dotRadius = (more = 0): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...DOT_SCALE.flatMap(([z, k]): [number, ExpressionSpecification] => [z, ['+', ['*', ['get', 'radius'], k], more]])] as unknown as ExpressionSpecification

/** The older a quake, the fainter. `more` is for its edge, which keeps the faintest ones findable. */
export const strength = (more = 0): ExpressionSpecification =>
  ['match', ['get', 'age'], ...AGES.flatMap((a, step) => [step, Math.min(1, a.strength + more)]), 1] as unknown as ExpressionSpecification
export const EDGE = 0.15

function ownLayers(theme: Theme): LayerSpecification[] {
  const c = PALETTE[theme]
  const { shallow, medium, deep } = DEPTH_BANDS
  const depth: ExpressionSpecification = ['match', ['get', 'band'], 'shallow', shallow[theme], 'medium', medium[theme], deep[theme]]
  const link: ExpressionSpecification = ['case', ['get', 'first'], c.first, c.ink]
  const line = (id: string, source: SourceId, colour: string | ExpressionSpecification, opacity: number | ExpressionSpecification): LayerSpecification => ({ id, type: 'line', source, paint: { 'line-color': colour, 'line-width': LINE_WIDTH, 'line-dasharray': dashes(0), 'line-opacity': opacity } })
  const pulse = (id: string, source: SourceId, colour: string | ExpressionSpecification): LayerSpecification => ({ id, type: 'circle', source, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 5, 'circle-color': 'transparent', 'circle-stroke-width': 1.5, 'circle-stroke-color': colour, 'circle-stroke-opacity': 0, 'circle-radius-transition': { duration: 0 }, 'circle-stroke-opacity-transition': { duration: 0 } } })
  return [
    { id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': c.ink, 'fill-opacity': 0.05 } },
    { id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': c.ink, 'line-width': 1.5, 'line-dasharray': [2, 2], 'line-opacity': 0.7 } },
    { id: 'waves-fill', type: 'fill', source: 'waves', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['match', ['get', 'wave'], 'P', c.ink, c.s], 'fill-opacity': ['*', 0.05, ['get', 'strength']] } },
    { id: 'waves-p', type: 'line', source: 'waves', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'wave'], 'P']], paint: { 'line-color': c.ink, 'line-width': 1.5, 'line-dasharray': [3, 2], 'line-opacity': ['*', 0.8, ['get', 'strength']] } },
    { id: 'waves-s', type: 'line', source: 'waves', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['==', ['get', 'wave'], 'S']], paint: { 'line-color': c.s, 'line-width': 2.5, 'line-opacity': ['get', 'strength'] } },
    { id: 'waves-name', type: 'symbol', source: 'waves', filter: ['has', 'name'], layout: { 'symbol-placement': 'line', 'symbol-spacing': 320, 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11, 'text-offset': [0, -0.9] }, paint: { 'text-color': ['match', ['get', 'wave'], 'P', c.ink, c.s], 'text-halo-color': c.halo, 'text-halo-width': 1.5, 'text-opacity': ['get', 'strength'] } },
    { id: 'links-edge', type: 'line', source: 'links', paint: { 'line-color': c.edge, 'line-width': LINE_WIDTH + 2, 'line-opacity': 0.5 } },
    line('first-line', 'first', c.first, FAINT),
    pulse('first-pulse', 'first', c.first),
    line('links-line', 'links', link, ['case', ['get', 'recorded'], 0.95, 0.5]),
    pulse('links-pulse', 'links', link),
    { id: 'quakes', type: 'circle', source: 'quakes', layout: { 'circle-sort-key': ['-', ['get', 'mag'], ['*', 10, ['get', 'age']]] }, paint: { 'circle-radius': dotRadius(), 'circle-color': depth, 'circle-opacity': strength(), 'circle-stroke-opacity': strength(EDGE), 'circle-stroke-width': 1, 'circle-stroke-color': ['match', ['get', 'band'], 'deep', medium[theme], c.edge] } },
    { id: 'stations', type: 'symbol', source: 'stations', layout: { 'icon-image': ['concat', ['get', 'icon'], `-${theme}`], 'icon-allow-overlap': true, 'symbol-sort-key': ['get', 'order'] } },
    { id: 'track-edge', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.edge, 'line-width': 6, 'line-opacity': 0.8 } },
    { id: 'track-line', type: 'line', source: 'track', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.ink, 'line-width': 2, 'line-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 0.35, 1, 0.95] } },
    { id: 'selected-dot', type: 'circle', source: 'selected', paint: { 'circle-radius': dotRadius(), 'circle-color': depth } },
    { id: 'selected-ring', type: 'circle', source: 'selected', paint: { 'circle-radius': dotRadius(4), 'circle-color': 'transparent', 'circle-stroke-width': 2.5, 'circle-stroke-color': c.ink } },
    { id: 'links-name', type: 'symbol', source: 'links', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'symbol-placement': 'line-center', 'text-field': ['get', 'label'], 'text-font': FONT, 'text-size': 13, 'text-offset': [0, -1], 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': link, 'text-halo-color': c.halo, 'text-halo-width': 2 } },
  ]
}

/** The hours along the lines of a tsunami's first wave: `turn` lays each along its line. Those on BMKG's map and those
    on the wider one `around` it are layers of their own, as they go at other zooms. */
export const TIMES = ['times', 'times-around'] as const
const timesLayer = (theme: Theme) => (id: typeof TIMES[number]): LayerSpecification => ({
  id, type: 'symbol', source: 'times', filter: ['==', ['get', 'around'], id === 'times-around'],
  layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 12, 'text-rotate': ['get', 'turn'], 'text-rotation-alignment': 'map', 'text-padding': 28, 'symbol-sort-key': ['get', 'minutes'] },
  paint: { 'text-color': PALETTE[theme].ink, 'text-halo-color': PALETTE[theme].halo, 'text-halo-width': 1.5, 'text-opacity': ['get', 'strength'], 'text-color-transition': { duration: 0 }, 'text-halo-color-transition': { duration: 0 } },
})
/** Their colours, which go between two zooms. Not their opacity: MapLibre works out one that hangs on the zoom and on
    the mark for whole zooms only, and leaves text of less than a tenth out. */
export function timesColours(theme: Theme, [from, gone]: readonly [number, number]) {
  const going = (colour: string): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], from, colour, gone, `${colour}00`]
  return { ink: going(PALETTE[theme].ink), halo: going(PALETTE[theme].halo) }
}

const DROP = new Set(['transportation', 'transportation_name', 'building', 'aeroway', 'landuse', 'landcover', 'park', 'aerodrome_label'])

function recolour(layer: LayerSpecification, theme: Theme): LayerSpecification {
  const c = PALETTE[theme]
  if (layer.type === 'background') return { ...layer, paint: { 'background-color': c.land } }
  const water = 'source-layer' in layer && String(layer['source-layer']).startsWith('water')
  if (layer.type === 'fill') return { ...layer, paint: { ...layer.paint, 'fill-color': c.sea } }
  if (layer.type === 'line') return { ...layer, paint: { ...layer.paint, 'line-color': water ? c.sea : c.border } }
  if (layer.type === 'symbol') return { ...layer, paint: { ...layer.paint, 'text-color': water ? c.water : c.text, 'text-halo-color': c.halo } }
  return layer
}

let base: Promise<StyleSpecification> | null = null

async function fetchBase(): Promise<StyleSpecification> {
  const res = await fetch(BASE)
  if (!res.ok) throw new Error(`Map style answered ${res.status}`)
  return await res.json() as StyleSpecification
}

export async function mapStyle(theme: Theme): Promise<StyleSpecification> {
  base ??= fetchBase().catch((e) => { base = null; throw e })
  const style = await base
  const ground = style.layers.filter(l => !('source-layer' in l && DROP.has(String(l['source-layer'])))).map(l => recolour(l, theme))
  const names = ground.findIndex(l => l.type === 'symbol')
  return {
    ...style,
    // fault lines lie on land and water, under the place names and everything of ours; a town's name wins over an hour's,
    // and an hour on BMKG's map, which stays longer, over one around it
    layers: [...ground.slice(0, names), ...faultLayers(FAULT_HUE[theme]), ...TIMES.map(timesLayer(theme)).reverse(), ...ground.slice(names), ...ownLayers(theme)],
    sources: { ...style.sources, ...Object.fromEntries(SOURCES.map(id => [id, empty])) },
  }
}
