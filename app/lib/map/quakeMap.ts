/* The MapLibre map, behind a small set of functions. QuakeMap.vue decides what to show; this draws it. */

import type { Feature, LineString, Point, Polygon } from 'geojson'
import type { GeoJSONSource, MapGeoJSONFeature, MapMouseEvent, StyleSpecification } from 'maplibre-gl'
import { LngLatBounds, Map, Marker, Popup, ScaleControl, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Quake } from '~/types/api'
import type { OpenStation, StationPin, TrackPoint } from '~/composables/useMapOverlay'
import { ageStep } from '~/lib/age'
import { boxRing, NEAR_KM, type Area, type Box } from '~/lib/area'
import { depthBand } from '~/lib/depth'
import { formatDepth, formatMag, wibShort } from '~/lib/format'
import { placeName } from '~/lib/places'
import { circle, haversine, unwrap, unwrapped, type LatLon } from '~/lib/geo'
import { sameQuake } from '~/lib/quakeList'
import type { Rings } from '~/lib/replay'
import { drawStationIcon, stationIcon } from './stationIcon'
import { dotScale, EDGE, mapStyle, SOURCES, strength, type SourceId, type Theme } from './style'
import { drawTrack } from './track'
import { createStationMark } from './stationMark'
import { createLinks, fanOf } from './links'
import { createCamera, roomIn, type Padding } from './camera'
import { createFaults } from './faults'

setWorkerUrl(workerUrl)

const INDONESIA: [[number, number], [number, number]] = [[94.5, -11.2], [141.5, 6.5]]
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** Dot size grows with magnitude, so a strong quake stands out. */
const radius = (mag: number | null) => 3 + Math.max(0, mag ?? 0) ** 1.6 * 0.62
const CLOSE = 5.4 // zoom that shows an island and its surroundings

interface Events { onMoved: () => void, onView: () => void, onQuake: (id: string) => void, onStation: (code: string | null) => void, onStationClick: (code: string) => void, onTrackPoint: (i: number | null) => void }

type Properties = Record<string, string | number>
const mark = ({ lat, lon }: LatLon, properties: Properties): Feature<Point> => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [unwrap(lon), lat] } })
const polygon = (ring: [number, number][], properties: Properties = {}): Feature<Polygon> => ({ type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [ring] } })
const line = (coordinates: [number, number][], properties: Properties): Feature<LineString> => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } })
const dot = (q: Quake, now = Date.now()) => mark(q, {
  id: q.id, age: ageStep(q.time, now), mag: q.mag ?? 0, radius: radius(q.mag), band: depthBand(q.depth),
  title: `M${formatMag(q.mag)} ${placeName(q.place)}`, detail: `${wibShort(q.time)} · ${formatDepth(q.depth)}`,
})

export async function createQuakeMap(container: HTMLElement, theme: Theme, padding: Padding, { onMoved, onView, onQuake, onStation, onStationClick, onTrackPoint }: Events) {
  const room = () => roomIn(container, padding)
  const map = new Map({
    container, style: await mapStyle(theme), bounds: INDONESIA, fitBoundsOptions: { padding: 12 },
    maxZoom: 12,
    attributionControl: false, // MapLegend.vue names the sources
    dragRotate: false, pitchWithRotate: false, touchPitch: false,
  })
  map.touchZoomRotate.disableRotation()
  map.setPadding(padding)
  map.fitBounds(INDONESIA, { padding: 12, duration: 0 })
  map.addControl(new ScaleControl({ maxWidth: 90 }), 'top-left') // seen only beside a track, which may lie in open sea
  map.setMissingStyleImageResolver((id) => {
    const icon = drawStationIcon(id)
    if (icon) map.addImage(id, icon, { pixelRatio: 2 })
  })
  await map.once('style.load')

  const fill = (id: SourceId, features: Feature[]) => map.getSource<GeoJSONSource>(id)?.setData({ type: 'FeatureCollection', features })

  /* ----- pointing at things ----- */

  // it tells of what is pointed at, also in a list beside the map, so the keyboard's focus stays there
  const popup = () => new Popup({ closeButton: false, closeOnClick: false, focusAfterOpen: false, offset: 12, className: 'map-note', maxWidth: '260px', padding })
  const note = popup()
  function showNote(at: LatLon, title: string, lines: string[], on = note) {
    const box = document.createElement('div')
    for (const [i, text] of [title, ...lines].entries()) {
      const line = document.createElement(i ? 'div' : 'strong')
      line.textContent = text
      box.append(line)
    }
    on.setLngLat([at.lon, at.lat]).setDOMContent(box).addTo(map)
  }

  /** Several marks can lie under the pointer; the one whose centre is nearest is meant. */
  function nearest(e: MapMouseEvent, reach: number): MapGeoJSONFeature | null {
    const around: [[number, number], [number, number]] = [[e.point.x - reach, e.point.y - reach], [e.point.x + reach, e.point.y + reach]]
    const distance = (f: MapGeoJSONFeature) => {
      const [lon, lat] = (f.geometry as Point).coordinates as [number, number]
      const p = map.project([unwrap(lon, e.lngLat.lng), lat]) // the copy of the world under the pointer
      return Math.hypot(p.x - e.point.x, p.y - e.point.y)
    }
    return map.queryRenderedFeatures(around, { layers: ['stations', 'quakes', 'selected-dot'] }).sort((a, b) => distance(a) - distance(b))[0] ?? null
  }
  function noteFor(f: MapGeoJSONFeature) {
    const [lon, lat] = (f.geometry as Point).coordinates as [number, number]
    showNote({ lat, lon }, f.properties.title, [f.properties.detail])
  }

  const links = createLinks(map, calm)
  const firstLink = createLinks(map, calm, 'first', true)
  const free = () => {
    const { clientWidth: w, clientHeight: h } = container
    return { left: padding.left, top: padding.top, right: w - padding.right, bottom: h - padding.bottom }
  }
  const firstMark = createStationMark(map, 'first', free, calm)
  const openMark = createStationMark(map, 'open', free, calm)
  // a note of its own: removing the marks' note must not take this one along
  const faultNote = popup()
  const faults = createFaults(map, { show: (at, title, lines) => showNote(at, title, lines, faultNote), hide: () => faultNote.remove() })
  let selected: Quake | null = null
  /** Next to the open quake, also when the date line or the map's own edge lies between them. */
  const beside = <T extends LatLon>(place: T): T => ({ ...place, lon: unwrap(place.lon, selected?.lon) })
  let pins: StationPin[] = []
  let fanned = false
  /** Something on the map itself is being pointed at. */
  let pointing = false
  /** Lines from the open quake to its stations. */
  function fan(on: boolean) {
    if (on === fanned) return
    fanned = on
    if (on) links.fan(selected!, pins)
    else links.clear()
  }

  let tracking = false
  /** The reader has moved the map since this quake was opened, so it is left where they put it. */
  let moved = false
  let dimmed = false
  /** What the style is told at runtime, so it can be told again after a change of theme. */
  function dress() {
    map.setPaintProperty('quakes', 'circle-opacity', dimmed ? 0.2 : strength())
    map.setPaintProperty('quakes', 'circle-stroke-opacity', dimmed ? 0.2 : strength(EDGE))
    for (const id of ['selected-dot', 'selected-ring']) map.setLayoutProperty(id, 'visibility', tracking ? 'none' : 'visible') // they would cover the path
    faults.dress()
  }

  map.on('mousemove', (e) => {
    if (tracking || map.isMoving()) return
    const hit = nearest(e, 2)
    const other = point(hit)
    map.getCanvas().style.cursor = other ? 'pointer' : ''
    if (other) noteFor(other)
    else if (hit?.layer.id !== 'stations') note.remove()
    if (hit) faults.clear() // a quake or a station wins over a line
    else faults.point(e, 6)
  })
  map.on('mouseout', () => {
    // a finger leaves nothing: this is only a tap on something else, such as the button in the note
    if (!matchMedia('(hover: hover)').matches) return
    faults.clear()
    if (!tracking) point(null)
  })
  map.on('click', (e) => {
    const hit = nearest(e, 14)
    const other = point(hit)
    if (other) onQuake(other.properties.id)
    // without a mouse the first tap shows the note, which has a button of its own
    if (hit?.layer.id === 'stations' && matchMedia('(hover: hover)').matches) onStationClick(hit.properties.code)
    if (hit || tracking) faults.clear()
    else faults.point(e, 12)
  })
  /** Shows what belongs to the mark under the pointer. Hands back a quake other than the open one. */
  function point(hit: MapGeoJSONFeature | null): MapGeoJSONFeature | null {
    pointing = Boolean(hit)
    const station = hit?.layer.id === 'stations'
    const open = hit && !station && hit.properties.id === selected?.id
    onStation(station ? hit.properties.code : null)
    fan(Boolean(open && pins.length))
    if (!hit) note.remove()
    return station || open ? null : hit
  }

  /* ----- what can be shown ----- */

  let newest: Marker | null = null
  let track: ReturnType<typeof drawTrack> | null = null

  const duration = (ms: number) => (calm() ? 0 : ms)
  function moveTo(place: LatLon, zoom?: number) {
    const center: [number, number] = [unwrap(place.lon), place.lat]
    const { lat, lng } = map.getCenter()
    // a slide over a long way would race past; a flight rises first
    if (!calm() && haversine({ lat, lon: lng }, place) > 1500) map.flyTo({ center, zoom, duration: 1800 })
    else map.easeTo({ center, zoom, duration: duration(1100) })
  }
  /** Back to the open quake, once nothing else about it is on the map. */
  const settle = () => { if (selected && !tracking && !pins.length && !framed.length && !moved) moveTo(selected, Math.max(CLOSE, Math.min(map.getZoom(), 7))) }
  /** Little room to show things in, as on a phone. */
  const small = () => room().x < 250
  const boundsOf = (places: LatLon[]) => places.map(beside).reduce((b, p) => b.extend([p.lon, p.lat]), new LngLatBounds())
  const fitTrack = () => {
    if (track) map.fitBounds(track.bounds, { padding: small() ? 36 : 70, maxZoom: 10, duration: duration(900) })
  }
  /** With room for a label beside or under a station at the edge. */
  const aroundPins = () => (small() ? { top: 36, right: 84, bottom: 36, left: 84 } : 48)
  function fitStations() {
    // as many as the lists show at first: one far station would zoom out to the whole country
    const first = pins.filter(p => p.first)
    const nearest = fanOf(pins)
    const shown = small() ? (first.length ? first : nearest.slice(0, 1)) : [...nearest.slice(0, 5), ...first]
    map.fitBounds(boundsOf(selected ? [selected, ...shown] : shown), { padding: aroundPins(), maxZoom: 8, duration: duration(900) })
  }
  /** Places a page wants in view, instead of the open quake. */
  let framed: LatLon[] = []
  const fitFramed = () => map.fitBounds(boundsOf(framed), { padding: small() ? 32 : 48, maxZoom: 7, duration: duration(1200) })

  const sizeNewest = () => {
    const node = newest?.getElement()
    node?.style.setProperty('--size', `${2 * Number(node.dataset.radius) * dotScale(map.getZoom()) + 8}px`)
  }
  map.on('zoom', sizeNewest)
  map.on('moveend', onView)
  map.on('move', (e) => {
    if (!e.originalEvent) return
    moved = true
    onMoved()
  }) // only the reader's own moves carry one

  /** Whether a place is in the part the reader can see, and if not, which way it lies: degrees clockwise from the right. */
  function direction(place: LatLon): number | null {
    const { x, y } = map.project([unwrap(place.lon, map.getCenter().lng), place.lat])
    const { left, top, right, bottom } = free()
    const [cx, cy] = [(left + right) / 2, (top + bottom) / 2]
    return x >= left && x <= right && y >= top && y <= bottom ? null : (Math.atan2(y - cy, x - cx) * 180) / Math.PI
  }

  const camera = createCamera(map, INDONESIA, room, calm)
  function goHome() {
    const { center, zoom } = camera.whole()
    moveTo(center, zoom)
  }

  return {
    /** For pages that draw layers of their own; they must take them away again. */
    map,
    setFaults: faults.set,
    camera,
    /** `now` in ms: a dot fades as its quake gets older. */
    setQuakes(quakes: Quake[], now: number) {
      fill('quakes', quakes.map(q => dot(q, now)))
    },

    /** Fade the other quakes while stations or a track are the subject. */
    dim(on: boolean) {
      dimmed = on
      dress()
    },

    /** Marks the newest quake; it ripples while the quake is only minutes old. */
    setNewest(quake: Quake | null, rippling: boolean) {
      newest?.remove()
      newest = null
      if (!quake) return
      const node = document.createElement('div')
      node.className = 'newest-mark'
      node.dataset.rippling = String(rippling)
      node.dataset.radius = String(radius(quake.mag))
      node.append(document.createElement('b'), ...Array.from({ length: 3 }, () => document.createElement('i')))
      newest = new Marker({ element: node }).setLngLat([unwrap(quake.lon), quake.lat]).addTo(map)
      sizeNewest()
    },

    /** Moves the map only when another quake is opened, not when this one is revised. */
    setSelected(quake: Quake | null) {
      const opened = quake && !(selected && sameQuake(selected, quake))
      selected = quake && unwrapped(quake)
      fill('selected', quake ? [dot(quake)] : [])
      if (!opened) return
      moved = false
      settle()
    },

    setStations(next: StationPin[] | null, around: LatLon | null) {
      const had = pins.length > 0
      const before = pins.find(p => p.first)
      pins = (next ?? []).map(beside)
      const first = pins.find(p => p.first) ?? null
      firstMark.show(first && { ...first, ...first.first! }, around, pins.filter(p => p !== first))
      if (!first || !around) firstLink.clear()
      else if (first.code !== before?.code || first.first!.recorded !== before.first!.recorded) firstLink.toFirst(unwrapped(around), first)
      fill('stations', pins.map(p => mark(p, { icon: stationIcon(p.tone, p.recorded), order: p.recorded ? 1 : 0, code: p.code })))
      fan(false)
      if (!pins.length) {
        note.remove()
        if (had) settle()
        return
      }
      if (!moved) fitStations()
    },
    /** Brought into view when it is not. */
    setOpenStation(station: OpenStation | null) {
      const named = station && pins.some(p => p.first && p.code === station.code) // it has its mark and name already
      openMark.show(station && !named ? { ...station, label: station.name, recorded: true } : null, selected, pins)
      if (!station || direction(station) === null) return
      map.fitBounds(boundsOf(selected ? [selected, station] : [station]), { padding: aroundPins(), maxZoom: map.getZoom(), duration: duration(900) })
    },
    /** `content` as a note at the station, and a line from it to the quake. */
    pointAtStation(pin: StationPin | null, content: HTMLElement) {
      if (!pin || !selected) {
        if (!fanned) links.clear() // the pointer may already be on the quake
        return void note.remove()
      }
      fanned = false
      faults.clear()
      links.station(beside(pin), selected)
      note.setLngLat([pin.lon, pin.lat]).setDOMContent(content).addTo(map)
    },

    setTrack(points: TrackPoint[] | null) {
      const redraw = Boolean(track && points)
      track?.remove()
      track = null
      tracking = Boolean(points)
      if (tracking) faults.clear()
      dress()
      if (!points) {
        note.remove()
        settle()
        return
      }
      track = drawTrack(map, points.map(unwrapped), !calm() && !redraw, onTrackPoint)
      if (!redraw) fitTrack() // new revisions: keep the reader's view
    },
    fitTrack,
    pointAtTrack(p: TrackPoint | null, i: number | null) {
      track?.highlight(i)
      if (p) showNote(p, p.title, p.lines)
      else if (tracking) note.remove()
    },

    /** Puts away the note of what was pointed at on the map itself. Says whether there was one. */
    closeNote(): boolean {
      const open = pointing || faultNote.isOpen()
      faults.clear()
      point(null)
      return open
    },

    /** The P and S rings. While they run faster than real time they carry no names. */
    setWaves(wave: LatLon & Rings | null) {
      fill('waves', wave
        ? (['p', 's'] as const).filter(w => wave[w] > 1).flatMap((w) => {
            const { outline, area } = circle(unwrapped(wave), wave[w])
            const properties = { wave: w.toUpperCase(), strength: wave.strength }
            return [polygon(area, properties), line(outline, { ...properties, ...(!wave.fast && { name: `${properties.wave} wave` }) })]
          })
        : [])
    },

    setArea(area: Area | null) {
      fill('area', area ? [polygon(area.kind === 'near' ? circle(unwrapped(area), NEAR_KM).area : boxRing(area))] : [])
    },
    /** The box the reader can see, not counting what the panel covers. */
    view(): Box {
      const { clientWidth: w, clientHeight: h } = map.getContainer()
      const p = map.getPadding() as Padding
      const nw = map.unproject([p.left, p.top])
      const se = map.unproject([w - p.right, h - p.bottom])
      return { west: nw.lng, north: nw.lat, east: se.lng, south: se.lat }
    },
    /** Lets the reader drag a box. Resolves to null when `signal` aborts first. */
    drawBox(signal: AbortSignal, onChange: (box: Box) => void): Promise<Box | null> {
      const canvas = map.getCanvas()
      map.dragPan.disable()
      canvas.style.cursor = 'crosshair'
      canvas.style.touchAction = 'none'
      return new Promise((resolve) => {
        let start: { x: number, y: number } | null = null
        let box: Box | null = null
        const done = new AbortController()
        const finish = (result: Box | null) => {
          done.abort()
          map.dragPan.enable()
          canvas.style.cursor = canvas.style.touchAction = ''
          resolve(result)
        }
        const on = { signal: done.signal }
        const place = (e: PointerEvent) => {
          const edge = canvas.getBoundingClientRect()
          return { x: e.clientX - edge.left, y: e.clientY - edge.top }
        }
        canvas.addEventListener('pointerdown', (e) => {
          start = place(e)
          canvas.setPointerCapture(e.pointerId)
        }, on)
        canvas.addEventListener('pointermove', (e) => {
          if (!start) return
          const end = place(e)
          const a = map.unproject([Math.min(start.x, end.x), Math.min(start.y, end.y)])
          const b = map.unproject([Math.max(start.x, end.x), Math.max(start.y, end.y)])
          box = { west: a.lng, north: a.lat, east: b.lng, south: b.lat }
          onChange(box)
        }, on)
        canvas.addEventListener('pointerup', (e) => {
          const end = place(e)
          const big = start && Math.hypot(end.x - start.x, end.y - start.y) > 24
          start = null
          if (big && box) finish(box) // a tap is not a box: keep waiting
        }, on)
        signal.addEventListener('abort', () => finish(null), on)
      })
    },

    moveTo,
    direction,
    /** Indonesia is out of sight, or small. */
    isAway(): boolean {
      const { zoom } = camera.whole()
      const [[west, south], [east, north]] = INDONESIA
      const { lat, lng } = map.getCenter()
      const lon = unwrap(lng)
      return map.getZoom() < zoom - 1 || lon < west - 5 || lon > east + 5 || lat < south - 5 || lat > north + 5
    },
    goHome,
    /** Brings these into view instead of the open quake alone. */
    frame(places: LatLon[]) {
      if (JSON.stringify(places) === JSON.stringify(framed)) return
      framed = places
      if (framed.length && !moved) fitFramed()
    },
    /** Back to that view, when the reader has moved away from it. */
    showFrame() {
      if (!framed.length) return
      moved = false
      fitFramed()
    },
    /** The same view for a window of another shape, unless the reader has chosen their own. */
    arrange() {
      if (moved) return
      if (tracking) fitTrack()
      else if (pins.length) fitStations()
      else if (framed.length) fitFramed()
      else if (selected) settle()
      else goHome()
    },
    /** Only when it differs: setting it stops a movement that is under way. */
    setPadding(p: Padding) {
      if (JSON.stringify(p) === JSON.stringify(padding)) return
      map.setPadding(padding = p)
      for (const popup of [note, faultNote]) popup.setPadding(p)
    },
    async setTheme(next: Theme) {
      const style = await mapStyle(next)
      const keep = (previous: StyleSpecification | undefined, incoming: StyleSpecification) => ({
        ...incoming,
        sources: { ...incoming.sources, ...Object.fromEntries(SOURCES.map(id => [id, previous!.sources[id]!])) },
      })
      map.setStyle(style, { diff: false, transformStyle: keep })
      await map.once('style.load')
      dress()
    },
    remove() {
      links.clear()
      firstLink.clear()
      firstMark.show(null, null, [])
      openMark.show(null, null, [])
      map.remove()
    },
  }
}

export type { Padding }
export type QuakeMapHandle = Awaited<ReturnType<typeof createQuakeMap>>
