/* Draws a tsunami on the map: BMKG's layers on the sea, our own first wave over them, and the gauges. It brings its
   own layers and takes them away again. */

import type { GeoJSONSource, Map } from 'maplibre-gl'
import { haversine, unwrapped, type LatLon } from '~/lib/geo'
import { createLinks } from '~/lib/map/links'
import { TIMES, timesColours, type Theme } from '~/lib/map/style'
import { LIMITS } from './field'
import { createFieldLayer, type Band } from './fieldLayer'
import { createFrontLayer } from './frontLayer'
import { createGaugeMarks } from './gaugeMarks'
import { fadingOf, lineStrength } from './placed'
import type { LayerName, PlacedField } from './layers'
import type { Front } from './travel'
import { SCALE, WATER } from './water'

const NAMES: LayerName[] = ['height', 'coast']
const FRONT = 'tsunami-front'

function bandsOf(name: LayerName, theme: Theme): Band[] {
  if (name === 'coast') return WATER[theme].map((colour, i) => ({ from: i + 0.5, to: i + 1.5, colours: [{ colour, opacity: 1 }, { colour, opacity: 1 }] }))
  const { faint, low, middle, high } = SCALE[theme]
  const band = (from: number, to: number, [a, b]: typeof faint | typeof low | typeof middle | typeof high): Band => ({ from, to, colours: [{ colour: a[0], opacity: a[1] }, { colour: b[0], opacity: b[1] }] })
  return [band(0, 1, faint), band(1, LIMITS.half, low), band(LIMITS.half, LIMITS.three, middle), band(LIMITS.three, 4, high)]
}
/** How surely a place must be covered to be drawn, and to be drawn in full. */
const COVER: Record<LayerName, [number, number]> = { height: [0.45, 0.95], coast: [0.5, 0.6] }

/** A line of this strength or less carries no hour. */
const FAINT = 0.25

/** On the way from one event to the next, the new page is there before the old one has gone. */
let current: { remove(): void } | null = null

export function createTsunamiLayers(map: Map, start: Theme, onChoose: (key: string) => void, onPoint: (key: string | null) => void, onClose: () => void) {
  current?.remove()
  let theme = start
  const shown: Record<LayerName, PlacedField | null> = { height: null, coast: null }
  let drawn: Partial<Record<LayerName, ReturnType<typeof createFieldLayer>>> = {}
  let front: Front | null = null
  let clock: [minutes: number | null, end: number] = [null, 1]
  let lined = false
  let spread: ReturnType<typeof createFrontLayer> | null = null
  const marks = createGaugeMarks(map, onChoose, onPoint, onClose)
  let still = false
  const links = createLinks(map, () => still || matchMedia('(prefers-reduced-motion: reduce)').matches)
  const ground = map.getContainer().style
  const id = (name: LayerName) => `tsunami-${name}`

  /** The hours along the lines, where these can be seen. */
  const names = () => ({
    type: 'FeatureCollection' as const,
    features: (lined && front ? front.marks : []).map(mark => ({ mark, strength: lineStrength(shown.height, mark, mark.minutes) })).filter(({ strength }) => strength > FAINT)
      .map(({ mark, mark: { lon, lat, minutes, turn }, strength }) => ({
        type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [lon, lat] }, properties: { name: `≈ ${minutes < 60 ? `${minutes} min` : `${minutes / 60} h`}`, minutes, turn, strength: 0.4 + 0.6 * strength, around: lineStrength(shown.height && { ...shown.height, around: undefined }, mark, minutes) <= FAINT },
      })),
  })
  function rename() {
    map.getSource<GeoJSONSource>('times')?.setData(names())
    const zooms = fadingOf(shown.height, front?.step)
    for (const [i, layer] of TIMES.entries()) {
      if (!map.getLayer(layer)) continue
      const { ink, halo } = timesColours(theme, zooms[i]!)
      map.setPaintProperty(layer, 'text-color', ink)
      map.setPaintProperty(layer, 'text-halo-color', halo)
    }
  }

  function add() {
    if (map.getLayer(id('height'))) return
    const { layers } = map.getStyle()
    // right above the sea, below rivers, borders and names: what is painted there is sea and nothing else
    const sea = layers.findLastIndex(l => l.type === 'fill' && l['source-layer'] === 'water')
    drawn = {}
    if (sea >= 0) {
      for (const name of NAMES) {
        const field = createFieldLayer(id(name), bandsOf(name, theme), COVER[name])
        drawn[name] = field
        map.addLayer(field.layer, layers[sea + 1]?.id)
        field.show(shown[name])
      }
      spread = createFrontLayer(FRONT, theme)
      map.addLayer(spread.layer, layers[sea + 1]?.id)
      spread.follow(shown.height)
      spread.show(front)
      spread.setLines(lined)
      spread.at(...clock)
      rename()
      ground.background = String(map.getPaintProperty('background', 'background-color')) // stands in for the land
      map.setPaintProperty('background', 'background-opacity', 0)
    }
    map.setLayoutProperty('quakes', 'visibility', 'none') // days or months apart from this event
  }
  function take() {
    for (const name of NAMES) if (map.getLayer(id(name))) map.removeLayer(id(name))
    if (map.getLayer(FRONT)) map.removeLayer(FRONT)
    lined = false
    rename()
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
      if (name !== 'height') return
      spread?.follow(field)
      rename()
    },
    /** Once the map has drawn all it has to: before that there is no sea to draw on. */
    drawn: () => new Promise<void>((done) => { if (map.loaded()) done(); else map.once('idle', () => done()) }),
    setFront(next: Front | null) {
      front = next
      spread?.show(front)
      rename()
    },
    /** Lines where the first wave was at every half hour. */
    setLines(on: boolean) {
      if (on === lined) return
      lined = on
      spread?.setLines(on)
      rename()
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
