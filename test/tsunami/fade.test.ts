// @vitest-environment happy-dom
/* All that is drawn on the sea, read from what the graphics card and MapLibre are really given: BMKG's colour, our lines
   and the playing wave by their uniforms, the times by the map's own style. On the way in they go together, each with the
   map it stands on, and past the date line they stay. */
import type { FeatureCollection, Point } from 'geojson'
import { expression, featureFilter, latest } from '@maplibre/maplibre-gl-style-spec'
import type { CustomLayerInterface, LayerSpecification, Map, SymbolLayerSpecification } from 'maplibre-gl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mapStyle, type Theme } from '~/lib/map/style'
import { createTsunamiLayers, type TsunamiLayers } from '~/lib/tsunami/mapLayers'
import { frameAt } from '~/lib/tsunami/picture'
import type { PlacedField } from '~/lib/tsunami/placed'
import type { Front } from '~/lib/tsunami/travel'

vi.mock('~/lib/tsunami/gaugeMarks', () => ({ createGaugeMarks: () => ({ remove() {} }) }))

const GROUND = { version: 8, sources: {}, layers: [
  { id: 'background', type: 'background' },
  { id: 'water', type: 'fill', source: 'ground', 'source-layer': 'water' },
  { id: 'town', type: 'symbol', source: 'ground', 'source-layer': 'place' },
] }

/** A sea that rises everywhere, `degrees` wide from `west` and the equator, as BMKG would draw it. */
function sea(west: number, degrees: number, perDegree: number): PlacedField {
  const size = degrees * perDegree
  return { field: { width: size, height: size, data: new Uint8Array(size * size * 3).fill(255), cut: true }, frame: frameAt(west, 0, perDegree, size, size) }
}
/** The close-up has 10 pixels a degree, the wider map 2. */
const [CLOSE, WIDE] = [sea(178, 6, 10), sea(160, 60, 2)]
const [ON_CLOSE, ON_WIDE] = [181, 210]
const FRONT: Front = { width: 481, height: 2, west: 160, north: 1, step: 1 / 12, data: new Float32Array(481 * 2 * 2), marks: [ON_CLOSE, ON_WIDE].map(lon => ({ lat: -3, lon, minutes: 60, turn: 0 })) }

const view = { zoom: 4, lon: 181 }
const WINDOW = 1000 // px
let shown: (LayerSpecification | CustomLayerInterface)[]
let restyled: () => void
let times: FeatureCollection<Point>
let layers: TsunamiLayers
const layer = (id: string) => shown.find(l => l.id === id)

/** Notes down the uniforms of every picture, and how the numbers for the textures come. */
const pictures: Record<string, number[]>[] = []
const uniforms: Record<string, number[]> = {}
const formats: string[] = []
let smooths = true
const card = new Proxy({} as Record<string, unknown>, { get(_, name: string) {
  if (name === name.toUpperCase()) return name // a constant
  if (name === 'getExtension') return (wanted: string) => wanted === 'OES_texture_float_linear' && smooths ? {} : null
  if (name === 'texImage2D') return (_: string, __: number, format: string) => formats.push(format)
  if (name === 'getUniformLocation') return (_: unknown, uniform: string) => uniform
  if (name === 'getProgramParameter') return () => true
  if (name === 'drawArrays') return () => pictures.push({ ...uniforms })
  if (name.startsWith('uniform')) return (at: string, ...given: (number | boolean | Iterable<number>)[]) => { uniforms[at] = given.flatMap(v => typeof v === 'number' ? [v] : typeof v === 'boolean' ? [] : [...v]) }
  return () => ({})
} }) as unknown as WebGL2RenderingContext

const map = {
  getZoom: () => view.zoom,
  getBounds() {
    const half = (WINDOW / 2 / (512 * 2 ** view.zoom)) * 360
    return { getWest: () => view.lon - half, getEast: () => view.lon + half }
  },
  getContainer: () => document.body,
  getStyle: () => ({ layers: shown }),
  isStyleLoaded: () => true,
  getLayer: layer,
  addLayer(added: CustomLayerInterface) {
    shown.push(added)
    added.onAdd?.(map as unknown as Map, card)
  },
  removeLayer(id: string) { shown = shown.filter(l => l.id !== id) },
  getPaintProperty: () => '#000000',
  setPaintProperty(id: string, name: string, value: unknown) {
    const at = layer(id) as { paint?: object }
    at.paint = { ...at.paint, [name]: value }
  },
  setLayoutProperty() {},
  getSource: (id: string) => ({ setData(data: FeatureCollection<Point>) { if (id === 'times') times = data } }),
  on(_: string, listener: () => void) { restyled = listener },
  off() {},
  triggerRepaint() {},
}

/** The pictures a layer draws now: one for each copy of the world. */
function drawn(id: 'tsunami-height' | 'tsunami-front') {
  pictures.length = 0
  const [scale, middle] = [(512 * 2 ** view.zoom) / (WINDOW / 2), (view.lon + 180) / 360]
  const mainMatrix = [scale, 0, 0, 0, 0, -scale, 0, 0, 0, 0, 1, 0, -scale * middle, 0, 0, 1]
  ;(layer(id) as CustomLayerInterface).render!(card, { defaultProjectionData: { mainMatrix } } as unknown as Parameters<NonNullable<CustomLayerInterface['render']>>[1])
  return [...pictures]
}
/** How much is left of what stands on the close-up and on the wider map. */
const left = (id: 'tsunami-height' | 'tsunami-front') => drawn(id)[0]?.opacity ?? [0, 0]

/** How solid the time at a place is written, by all layers that take it. */
function written(lon: number) {
  const { properties } = times.features.find(f => f.geometry.coordinates[0] === lon)!
  const seen = { type: 1 as const, properties: properties! }
  const paint = ({ paint }: SymbolLayerSpecification, name: 'text-opacity' | 'text-color' | 'text-halo-color') => {
    const made = expression.createPropertyExpression(paint?.[name] ?? 1, name, latest.paint_symbol[name])
    if (made.result === 'error') throw new Error(`${name}: ${made.value.map(e => e.message).join()}`)
    const [at, whole] = [(zoom: number) => made.value.evaluate({ zoom }, seen), Math.floor(view.zoom)]
    // what hangs on the zoom and on the feature MapLibre works out for whole zooms, and slides between these
    return made.value.kind === 'composite' ? at(whole) + (at(whole + 1) - at(whole)) * (view.zoom - whole) : at(view.zoom)
  }
  const drawn = (opacity: number) => opacity < 0.1 ? 0 : opacity // MapLibre leaves fainter text out, whatever its colour
  return shown.filter((l): l is SymbolLayerSpecification => l.type === 'symbol' && l.source === 'times')
    .filter(l => featureFilter(l.filter, 'filter').filter({ zoom: view.zoom }, seen))
    .reduce((sum, l) => {
      const { a } = paint(l, 'text-color')
      expect(paint(l, 'text-halo-color').a).toBeCloseTo(a)
      return sum + drawn(paint(l, 'text-opacity')) * a
    }, 0)
}
function look(zoom: number, lon = 181) { Object.assign(view, { zoom, lon }) }
/** The same as a share of what it is from afar. */
function namesLeft(...places: number[]) {
  const { zoom } = view
  const now = places.map(written)
  look(2)
  const afar = places.map(written)
  look(zoom)
  return now.map((v, i) => v / afar[i]!)
}
const near = (...values: number[]) => values.map(v => expect.closeTo(v, 2))

const styled = async (theme: Theme) => { shown = structuredClone((await mapStyle(theme)).layers) }
beforeEach(async () => {
  vi.stubGlobal('fetch', async () => Response.json(GROUND))
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  await styled('dark')
  look(4)
  layers = createTsunamiLayers(map as unknown as Map, 'dark', vi.fn(), vi.fn(), vi.fn())
  layers.setFront(FRONT)
  layers.setLines(true)
  layers.setLayer('height', { ...CLOSE, around: WIDE })
})
afterEach(() => {
  layers.remove()
  vi.unstubAllGlobals()
})

describe('on the way in', () => {
  // by hand: from where a pixel of BMKG's map is 28 px large on screen to where it is 70
  const STEPS: [zoom: number, onClose: number, onWide: number][] = [[5, 1, 1], [6, 1, 0.47], [6.5, 1, 0.09], [7, 1, 0], [7.6, 1, 0], [8, 0.71, 0], [8.5, 0.34, 0], [9, 0, 0], [12, 0, 0]]
  it.each(STEPS)('at zoom %s colour, lines, times and wave are all at %s, and at %s on the wider map', (zoom, onClose, onWide) => {
    look(zoom)
    expect(left('tsunami-height')).toEqual(near(onClose, onWide))
    expect(left('tsunami-front')).toEqual(near(onClose, onWide))
    expect(namesLeft(ON_CLOSE, ON_WIDE)).toEqual(near(onClose, onWide))
    layers.setLines(false)
    layers.setClock(30, 90)
    expect(left('tsunami-front')).toEqual(near(onClose, onWide))
  })
  it('all go with the one map there is', () => {
    layers.setLayer('height', WIDE)
    look(6.5)
    expect([left('tsunami-height')[0], left('tsunami-front')[0], ...namesLeft(ON_CLOSE, ON_WIDE)]).toEqual(near(0.09, 0.09, 0.09, 0.09))
  })
  it.each([[7.5, 1], [8.5, 0.53], [9, 0.16], [9.5, 0]])('at zoom %s our own cells stand for BMKG\'s when there is no map of it: %s', (zoom, all) => {
    layers.setLayer('height', null)
    look(zoom)
    expect([left('tsunami-front')[0], ...namesLeft(ON_CLOSE, ON_WIDE)]).toEqual(near(all, all, all))
  })
  it('the times also go after a change of theme, which builds the style anew', async () => {
    layers.setTheme('light')
    await styled('light')
    restyled()
    look(8.5)
    expect(namesLeft(ON_CLOSE, ON_WIDE)).toEqual(near(0.34, 0))
  })
})

describe('the times of our lines', () => {
  it.each([[true, 'RG32F'], [false, 'RG16F']])('on a card that can smooth numbers of 32 bits (%s) come as %s: in 16 a line frays when zoomed in on', (can, format) => {
    smooths = can
    formats.length = 0
    layers.setFront(FRONT)
    drawn('tsunami-front')
    expect(formats[0]).toBe(format)
  })
})

describe('where the map repeats the world', () => {
  /** Where the left edge of each picture comes on screen: -1 is the left of the window, 1 the right. */
  const edges = (id: 'tsunami-height' | 'tsunami-front') => drawn(id).map(({ matrix, place }) => matrix![0]! * place![0]! + matrix![12]!)
  it.each(['tsunami-height', 'tsunami-front'] as const)('%s stays when the middle of the map crosses the date line, which MapLibre then writes as -179', (id) => {
    look(4, 181)
    const before = edges(id)
    expect(before).toHaveLength(1)
    look(4, -179)
    expect(edges(id)).toEqual(before.map(v => expect.closeTo(v, 3)))
  })
  it.each(['tsunami-height', 'tsunami-front'] as const)('%s is in every copy on screen, as the times are', (id) => {
    look(0, 0)
    const [first, second, ...more] = edges(id)
    expect(more).toEqual([])
    expect(second! - first!).toBeCloseTo(512 / (WINDOW / 2)) // one world apart
  })
})
