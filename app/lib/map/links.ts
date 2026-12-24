/* The line between a station and the earthquake while one of them is pointed at. After the detector
   lines of the owner's radar app: same dashes, march and pulse. Drawn by the map itself, so the lines
   stay under the marks and move with it. Nothing runs while no line is shown. */

import type { Feature } from 'geojson'
import type { GeoJSONSource, Map } from 'maplibre-gl'
import type { StationPin } from '~/composables/useMapOverlay'
import type { LatLon } from '~/lib/geo'

const DRAW_MS = 300
const MOST = 20
export const LINE_WIDTH = 1.5
const DASH = 6 // px on, and as many off
const MARCH = 10 // px a second
const PULSE_MS = 1600
/** The line to the first station, once it has played. */
export const FAINT = 0.4

/** The stations to link when the quake is pointed at: those that recorded something first, and not too many. */
export const fanOf = (pins: StationPin[]) => [...pins.filter(p => p.recorded), ...pins.filter(p => !p.recorded)].slice(0, MOST)

/** The dashes after marching `px`, as MapLibre wants them: dash, gap, dash, gap, in line widths. */
export function dashes(px: number): number[] {
  const s = px % (2 * DASH)
  const pattern = s <= DASH ? [0, s, DASH, DASH - s] : [s - DASH, DASH, 2 * DASH - s, 0]
  return pattern.map(v => v / LINE_WIDTH)
}

/** The ring that grows and fades at the far end. */
export function pulse(ms: number) {
  const phase = (ms % PULSE_MS) / PULSE_MS
  return { radius: 5 + 16 * phase, opacity: 0.6 * (1 - phase) }
}

export interface Link { from: LatLon, to: LatLon, recorded: boolean, first: boolean, label: string }

/** The first `share` (0 to 1) of every line; once complete, also the marks that pulse and the names. */
export function linkFeatures(links: Link[], share: number): Feature[] {
  return links.flatMap(({ from, to, recorded, first, label }): Feature[] => {
    const end = [from.lon + (to.lon - from.lon) * share, from.lat + (to.lat - from.lat) * share]
    const line: Feature = { type: 'Feature', properties: { recorded, first, label: share < 1 ? '' : label }, geometry: { type: 'LineString', coordinates: [[from.lon, from.lat], end] } }
    return share < 1 ? [line] : [line, { type: 'Feature', properties: { first }, geometry: { type: 'Point', coordinates: end } }]
  })
}

/** `source` is also the start of its layers' names. `once`: the line plays through once and then stays, faint. */
export function createLinks(map: Map, calm: () => boolean, source: 'links' | 'first' = 'links', once = false) {
  let frame = 0
  const fill = (features: Feature[]) => map.getSource<GeoJSONSource>(source)?.setData({ type: 'FeatureCollection', features })
  const line = `${source}-line`
  const ring = `${source}-pulse`

  function show(links: Link[]) {
    cancelAnimationFrame(frame)
    if (once) map.setPaintProperty(line, 'line-opacity', FAINT)
    if (calm() || !links.length) return void fill(linkFeatures(links, 1))
    if (once) map.setPaintProperty(line, 'line-opacity', 0.95)
    const started = performance.now()
    let marched = -1
    let drawn = 0
    const draw = (now: number) => {
      const ms = Math.max(0, now - started)
      if (drawn < 1) {
        drawn = Math.min(1, ms / DRAW_MS)
        fill(linkFeatures(links, 1 - (1 - drawn) ** 3))
      }
      const px = Math.floor((ms / 1000) * MARCH)
      if (px !== marched) map.setPaintProperty(line, 'line-dasharray', dashes(marched = px))
      const { radius, opacity } = pulse(Math.max(0, ms - DRAW_MS))
      map.setPaintProperty(ring, 'circle-radius', radius)
      map.setPaintProperty(ring, 'circle-stroke-opacity', opacity)
      if (once && ms > DRAW_MS + PULSE_MS) {
        map.setPaintProperty(ring, 'circle-stroke-opacity', 0)
        map.setPaintProperty(line, 'line-opacity', FAINT)
        return
      }
      frame = requestAnimationFrame(draw)
    }
    draw(started)
  }

  return {
    /** One station: from it to the quake, with its distance and time. */
    station: (pin: LatLon & Pick<StationPin, 'recorded' | 'first' | 'reach'>, quake: LatLon) => show([{ from: pin, to: quake, recorded: pin.recorded, first: Boolean(pin.first), label: pin.reach }]),
    /** The quake: out to the first station. */
    toFirst: (quake: LatLon, pin: StationPin) => show([{ from: quake, to: pin, recorded: true, first: true, label: '' }]),
    /** The quake: out to its stations. */
    fan: (quake: LatLon, pins: StationPin[]) => show(fanOf(pins).map(pin => ({ from: quake, to: pin, recorded: pin.recorded, first: Boolean(pin.first), label: '' }))),
    clear: () => show([]),
  }
}
