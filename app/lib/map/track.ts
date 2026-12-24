/* The path of a location through BMKG's revisions, drawn like a storm track. */

import type { FeatureCollection } from 'geojson'
import type { GeoJSONSource, Map } from 'maplibre-gl'
import { LngLatBounds, Marker } from 'maplibre-gl'
import type { TrackPoint } from '~/composables/useMapOverlay'
import type { LatLon } from '~/lib/geo'

const DRAW_MS = 1100

interface Spot extends LatLon { at: number[], node?: HTMLButtonElement }

const SIDES = { right: [1, 0], left: [-1, 0], above: [0, 1], below: [0, -1] } as const

/** The side of a mark with the fewest and farthest neighbours, so its name does not cover them. */
export function freeSide(spot: LatLon, spots: LatLon[]): keyof typeof SIDES {
  const crowding = ([x, y]: readonly [number, number]) => spots.reduce((sum, s) => {
    if (s === spot) return sum
    const dx = (s.lon - spot.lon) * Math.cos((spot.lat * Math.PI) / 180)
    const dy = s.lat - spot.lat
    const far = Math.hypot(dx, dy)
    return sum + Math.max(0, (dx * x + dy * y) / far) ** 2 / far
  }, 0)
  return (Object.keys(SIDES) as (keyof typeof SIDES)[]).sort((a, b) => crowding(SIDES[a]) - crowding(SIDES[b]))[0]!
}

/** Straight legs between places, each with its age from 0 (first) to 1 (latest). */
function legsOf(points: TrackPoint[]) {
  return points.slice(1).flatMap((to, i) => {
    const from = points[i]!
    return from.lat === to.lat && from.lon === to.lon ? [] : [{ from, to, age: (i + 1) / (points.length - 1) }]
  })
}

/** The first `share` (0 to 1) of the path. */
function partial(legs: ReturnType<typeof legsOf>, share: number): FeatureCollection {
  const reach = share * legs.length
  return {
    type: 'FeatureCollection',
    features: legs.slice(0, Math.ceil(reach)).map(({ from, to, age }, i) => {
      const part = Math.min(1, reach - i)
      return {
        type: 'Feature', properties: { age },
        geometry: { type: 'LineString', coordinates: [[from.lon, from.lat], [from.lon + (to.lon - from.lon) * part, from.lat + (to.lat - from.lat) * part]] },
      }
    }),
  }
}

/** `onPick` gets the index the reader points at or focuses, null when they leave. */
export function drawTrack(map: Map, points: TrackPoint[], animate: boolean, onPick: (i: number | null) => void) {
  // asked for each time: a change of theme replaces the source
  const setPath = (share: number) => map.getSource<GeoJSONSource>('track')?.setData(partial(legs, share))
  const spots: Spot[] = []
  const spotOf = points.map((p, i) => {
    let spot = spots.find(s => s.lat === p.lat && s.lon === p.lon)
    if (!spot) spots.push(spot = { lat: p.lat, lon: p.lon, at: [] })
    spot.at.push(i)
    return spot
  })
  const first = spotOf[0]!
  const last = spotOf.at(-1)!
  const legs = legsOf(points)

  const markers = spots.map((spot) => {
    const name = spot === last ? (spot === first ? 'First and latest' : 'Latest') : spot === first ? 'First' : ''
    const pick = spot === first && spot !== last ? spot.at[0]! : spot.at.at(-1)!
    const point = points[pick]!
    const node = document.createElement('button')
    node.type = 'button'
    node.className = 'track-mark'
    node.dataset.checked = String(point.checked)
    node.dataset.end = String(Boolean(name))
    node.setAttribute('aria-label', [name || 'In between', point.title, ...point.lines].join(', '))
    const dot = document.createElement('span')
    dot.className = 'track-dot'
    if (animate) dot.style.animationDelay = `${(spot.at[0]! / points.length) * DRAW_MS}ms`
    node.append(dot)
    if (name) {
      const label = document.createElement('span')
      label.className = 'track-name'
      label.dataset.side = freeSide(spot, spots)
      label.textContent = name
      node.append(label)
    }
    node.onpointerenter = node.onfocus = () => onPick(pick)
    node.onpointerleave = node.onblur = () => onPick(null)
    spot.node = node
    const marker = new Marker({ element: node }).setLngLat([spot.lon, spot.lat]).addTo(map)
    node.style.zIndex = name ? '3' : '2'
    return marker
  })

  let frame = 0
  const started = performance.now()
  const draw = (now: number) => {
    const t = animate ? Math.min(1, (now - started) / DRAW_MS) : 1
    setPath(1 - (1 - t) ** 3)
    if (t < 1) frame = requestAnimationFrame(draw)
  }
  draw(started)

  return {
    bounds: spots.reduce((box, s) => box.extend([s.lon, s.lat]), new LngLatBounds()),
    highlight(i: number | null) {
      spots.forEach((s) => { s.node!.dataset.on = String(i !== null && s === spotOf[i]) })
    },
    remove() {
      cancelAnimationFrame(frame)
      markers.forEach(m => m.remove())
      setPath(0)
    },
  }
}
