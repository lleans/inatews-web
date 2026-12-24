/* Draws a tsunami on the map: BMKG's layers on the sea, and the gauges. It brings its own layers and takes
   them away again. */

import type { Map } from 'maplibre-gl'
import { haversine, unwrapped, type LatLon } from '~/lib/geo'
import { createLinks } from '~/lib/map/links'
import type { Theme } from '~/lib/map/style'
import { LIMITS } from './field'
import { createFieldLayer, type Band } from './fieldLayer'
import { createFrontLayer } from './frontLayer'
import { createGaugeMarks } from './gaugeMarks'
import type { LayerName, PlacedField } from './layers'
import type { Front } from './travel'
import { WATER } from './water'

const NAMES: LayerName[] = ['height', 'coast']
const FRONT = 'tsunami-front'

/** The palest class comes in four steps of BMKG's own opacity, which add up. */
const PALE = [[0.12, 0.08], [0.35, 0.1], [0.6, 0.12], [0.85, 0.14]] as const

function bandsOf(name: LayerName, theme: Theme): Band[] {
  const [low, middle, high] = WATER[theme]
  if (name === 'coast') return [low, middle, high].map((colour, i) => ({ from: i + 0.5, colour, opacity: 1 }))
  return [
    ...PALE.map(([from, opacity]) => ({ from, colour: low, opacity })),
    { from: LIMITS.half, colour: middle, opacity: 0.8 },
    { from: LIMITS.three, colour: high, opacity: 0.85 },
  ]
}
/** How surely a place must be covered to be drawn, and to be drawn in full. */
const COVER: Record<LayerName, [number, number]> = { height: [0.45, 0.95], coast: [0.5, 0.6] }

/** On screen, how large a pixel of BMKG's picture may grow before the layer fades: it must not look surveyed. */
const [LARGE, TOO_LARGE] = [28, 70]
const opacityAt = (zoom: number, perDegree: number) => {
  const pixel = (512 * 2 ** zoom) / 360 / perDegree
  return Math.max(0, Math.min(1, 1 - Math.log2(pixel / LARGE) / Math.log2(TOO_LARGE / LARGE)))
}

/** On the way from one event to the next, the new page is there before the old one has gone. */
let current: { remove(): void } | null = null

export function createTsunamiLayers(map: Map, start: Theme, onChoose: (key: string) => void, onPoint: (key: string | null) => void, onClose: () => void) {
  current?.remove()
  let theme = start
  const shown: Record<LayerName, PlacedField | null> = { height: null, coast: null }
  let drawn: Partial<Record<LayerName, ReturnType<typeof createFieldLayer>>> = {}
  let front: Front | null = null
  let clock: [minutes: number | null, end: number] = [null, 1]
  let spread: ReturnType<typeof createFrontLayer> | null = null
  const marks = createGaugeMarks(map, onChoose, onPoint, onClose)
  let still = false
  const links = createLinks(map, () => still || matchMedia('(prefers-reduced-motion: reduce)').matches)
  const ground = map.getContainer().style
  const id = (name: LayerName) => `tsunami-${name}`

  function add() {
    if (map.getLayer(id('height'))) return
    const { layers } = map.getStyle()
    // right above the sea, below rivers, borders and names: what is painted there is sea and nothing else
    const sea = layers.findLastIndex(l => l.type === 'fill' && l['source-layer'] === 'water')
    drawn = {}
    if (sea >= 0) {
      for (const name of NAMES) {
        const field = createFieldLayer(id(name), bandsOf(name, theme), COVER[name], opacityAt)
        drawn[name] = field
        map.addLayer(field.layer, layers[sea + 1]?.id)
        field.show(shown[name])
      }
      spread = createFrontLayer(FRONT, theme)
      map.addLayer(spread.layer, layers[sea + 1]?.id)
      spread.show(front)
      spread.at(...clock)
      ground.background = String(map.getPaintProperty('background', 'background-color')) // stands in for the land
      map.setPaintProperty('background', 'background-opacity', 0)
    }
    map.setLayoutProperty('quakes', 'visibility', 'none') // days or months apart from this event
  }
  function take() {
    for (const name of NAMES) if (map.getLayer(id(name))) map.removeLayer(id(name))
    if (map.getLayer(FRONT)) map.removeLayer(FRONT)
    drawn = {}
    spread = null
    if (map.getLayer('background')) map.setPaintProperty('background', 'background-opacity', 1)
    ground.background = ''
    if (map.getLayer('quakes')) map.setLayoutProperty('quakes', 'visibility', 'visible')
  }
  map.on('style.load', add) // a change of theme builds the style anew
  if (map.isStyleLoaded() || map.getLayer('quakes')) add()

  const layers = {
    setTheme(next: Theme) { theme = next },
    setLayer(name: LayerName, field: PlacedField | null) {
      if (field === shown[name]) return
      shown[name] = field
      drawn[name]?.show(field)
    },
    /** Once the map has drawn all it has to: before that there is no sea to draw on. */
    drawn: () => new Promise<void>((done) => { if (map.loaded()) done(); else map.once('idle', () => done()) }),
    setFront(next: Front | null) {
      front = next
      spread?.show(front)
    },
    setClock(minutes: number | null, end: number) {
      clock = [minutes, end]
      spread?.at(minutes, end)
    },
    setGauges: marks.set,
    sees: marks.sees,
    /** A line from a gauge to the quake with the distance, like that of a station. `pointed`: its dashes move. */
    setLine(gauge: LatLon | null, quake: LatLon | null, pointed: boolean) {
      if (!gauge || !quake) return links.clear()
      still = !pointed
      links.station({ ...unwrapped({ lat: gauge.lat, lon: gauge.lon }), recorded: true, reach: `${Math.round(haversine(gauge, quake)).toLocaleString('en')} km` }, unwrapped({ lat: quake.lat, lon: quake.lon }))
    },
    remove() {
      if (current !== layers) return
      current = null
      map.off('style.load', add)
      links.clear()
      marks.remove()
      take()
    },
  }
  current = layers
  return layers
}
export type TsunamiLayers = ReturnType<typeof createTsunamiLayers>
