// @vitest-environment happy-dom
/* Stations around a quake anywhere in the world: the lines to it take the short way, also across the date line and
   across the edge the map has at 62° W, and the map shows only the part of the world they are in. */
import type { GeoJSON, LineString } from 'geojson'
import type { LngLatBounds } from 'maplibre-gl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StationPin } from '~/composables/useMapOverlay'
import { createQuakeMap, type QuakeMapHandle } from '~/lib/map/quakeMap'
import type { Quake } from '~/types/api'

/** What the map was given to draw, by source, the last view it was asked for, and what listens to it. */
const drawn = vi.hoisted(() => ({ data: {} as Record<string, GeoJSON>, bounds: null as unknown as LngLatBounds, on: {} as Record<string, (e: unknown) => void>, under: [] as unknown[] }))

vi.mock('maplibre-gl', () => {
  class Bounds {
    west = Infinity
    south = Infinity
    east = -Infinity
    north = -Infinity
    extend([lon, lat]: [number, number]) {
      [this.west, this.east] = [Math.min(this.west, lon), Math.max(this.east, lon)];
      [this.south, this.north] = [Math.min(this.south, lat), Math.max(this.north, lat)]
      return this
    }
  }
  class Overlay {
    setLngLat() { return this }
    setDOMContent() { return this }
    addTo() { return this }
    remove() { return this }
    isOpen() { return false }
  }
  class Map {
    touchZoomRotate = { disableRotation() {} }
    canvas = { style: {} }
    on(event: string, listener: (e: unknown) => void) { drawn.on[event] = listener }
    async once() {}
    getSource = (id: string) => ({ setData: (data: GeoJSON) => { drawn.data[id] = data } })
    fitBounds(bounds: unknown) { drawn.bounds = bounds as LngLatBounds }
    queryRenderedFeatures = () => drawn.under
    project = ([lon, lat]: [number, number]) => ({ x: lon, y: lat })
    getCanvas() { return this.canvas }
    getCenter = () => ({ lng: 118, lat: 0 })
    getZoom = () => 4
    isMoving = () => false
    easeTo() {}
    setPadding() {}
    addControl() {}
    setPaintProperty() {}
    setLayoutProperty() {}
    setMissingStyleImageResolver() {}
  }
  return { Map, LngLatBounds: Bounds, Popup: Overlay, Marker: Overlay, ScaleControl: Overlay, setWorkerUrl: () => {} }
})
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '' }))
vi.mock('~/lib/map/style', async original => ({ ...await original<object>(), mapStyle: async () => ({}) }))

const TIME = '2026-12-18T07:06:48Z'
const quake = (lat: number, lon: number): Quake => ({ id: 'q', bmgId: null, wibIds: [], time: TIME, lat, lon, depth: 10, mag: 7, place: 'Here', placeLang: 'en', reviewed: null, phases: null, felt: null, tsunami: null, firstSeen: TIME, updatedAt: TIME })
const pin = (code: string, lat: number, lon: number): StationPin => ({ code, lat, lon, title: code, detail: '', reach: '', recorded: true, tone: 'none' })

/** Quake, station, and the longitudes the line runs between, from the station to the quake. */
const CASES: [name: string, quake: Quake, station: StationPin, from: number, to: number][] = [
  ['Rat Islands to Adak, across the date line', quake(51.857, 176.926), pin('IU.ADK', 51.8823, -176.6842), 183.3158, 176.926],
  ['Tonga to Niue', quake(-19.631, -173.417), pin('AU.NIUE', -19.0763, -169.9272), 190.0728, 186.583],
  ['Chiapas to Comitán', quake(16.549, -93.425), pin('MX.CCIG', 16.2789, -92.1367), 267.8633, 266.575],
  ['Antigua to Montserrat, across the edge of the map', quake(17.1, -61.5), pin('MC.MB', 16.75, -62.2), -62.2, -61.5],
  ['Montserrat to Antigua, the other way', quake(16.75, -62.2), pin('CU.ANWB', 17.6685, -61.7856), 298.2144, 297.8],
  ['Kamchatka to Petropavlovsk', quake(52.56, 160.04), pin('IU.PET', 53.0233, 158.6499), 158.6499, 160.04],
  ['the Savu Sea to Kappang', quake(-9.789, 121.372), pin('II.KAPI', -5.0142, 119.7517), 119.7517, 121.372],
]

let map: QuakeMapHandle
const line = () => {
  const data = drawn.data.links as { features: { geometry: LineString }[] }
  return data.features.find(f => f.geometry.type === 'LineString')!.geometry.coordinates
}
const rounded = (places: number[][]) => places.map(p => p.map(v => +v.toFixed(4)))

beforeEach(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true })) // no motion: every line is there at once
  const box = document.createElement('div')
  Object.defineProperties(box, { clientWidth: { value: 1440 }, clientHeight: { value: 900 } })
  const nothing = () => {}
  map = await createQuakeMap(box, 'light', { top: 0, right: 0, bottom: 0, left: 0 }, { onMoved: nothing, onView: nothing, onQuake: nothing, onStation: nothing, onStationClick: nothing, onTrackPoint: nothing })
})
afterEach(() => { vi.unstubAllGlobals() })

describe.each(CASES)('%s', (_, at, station, from, to) => {
  beforeEach(() => {
    map.setSelected(at)
    map.setStations([station], at)
  })

  it('draws the line from the station the short way', () => {
    map.pointAtStation(station, document.createElement('div'))
    expect(rounded(line())).toEqual([[from, station.lat], [to, at.lat]])
  })
  it('and the same way back from the quake', () => {
    drawn.under = [{ layer: { id: 'selected-dot' }, properties: { id: at.id }, geometry: { type: 'Point', coordinates: [at.lon, at.lat] } }]
    drawn.on.mousemove!({ point: { x: 0, y: 0 }, lngLat: { lng: at.lon, lat: at.lat } })
    expect(rounded(line())).toEqual([[to, at.lat], [from, station.lat]])
  })
  it('shows the two and what lies between them', () => {
    const { west, east, south, north } = drawn.bounds as unknown as Record<'west' | 'east' | 'south' | 'north', number>
    expect(rounded([[west, south], [east, north]])).toEqual([[Math.min(from, to), Math.min(at.lat, station.lat)], [Math.max(from, to), Math.max(at.lat, station.lat)]])
  })
})
