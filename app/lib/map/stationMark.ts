/* A station singled out: a larger diamond over the others, its name always beside it. The one the first
   wave reached first has a colour of its own; the one whose history is open wears the ink. */

import { Marker, type Map } from 'maplibre-gl'
import type { LatLon } from '~/lib/geo'

export interface StationMark extends LatLon {
  code: string
  label: string
  /** Filled, or hollow for our estimate. */
  recorded: boolean
}

interface Spot { x: number, y: number }
interface Box { left: number, top: number, right: number, bottom: number }
const SIDES = ['right', 'left', 'below', 'above'] as const
type Side = typeof SIDES[number]

const GAP = 13 // from the station to its label, as in the CSS
const AROUND_QUAKE = 18
const AROUND_STATION = 7
const SLIDE_MS = 600

function labelBox({ x, y }: Spot, { w, h }: { w: number, h: number }, side: Side): Box {
  const cx = side === 'right' ? x + GAP + w / 2 : side === 'left' ? x - GAP - w / 2 : x
  const cy = side === 'below' ? y + GAP + h / 2 : side === 'above' ? y - GAP - h / 2 : y
  return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 }
}
const covers = (b: Box, { x, y }: Spot, reach: number) => x > b.left - reach && x < b.right + reach && y > b.top - reach && y < b.bottom + reach

/** Where the label hides least: never the quake, not cut off by a panel, and then as few stations as possible.
    It stays on `now` unless another side is better. */
export function labelSide(at: Spot, size: { w: number, h: number }, room: Box, quake: Spot, others: Spot[], now?: Side): Side {
  const cost = (side: Side) => {
    const box = labelBox(at, size, side)
    const cut = box.left < room.left || box.right > room.right || box.top < room.top || box.bottom > room.bottom
    return (covers(box, quake, AROUND_QUAKE) ? 1000 : 0) + (cut ? 100 : 0) + others.filter(o => covers(box, o, AROUND_STATION)).length
  }
  return [...(now ? [now] : []), ...SIDES].reduce((best, side) => (cost(side) < cost(best) ? side : best))
}

export function createStationMark(map: Map, kind: 'first' | 'open', room: () => Box, calm: () => boolean) {
  const node = document.createElement('div')
  node.className = 'station-mark'
  node.dataset.kind = kind
  const mark = document.createElement('i')
  const label = document.createElement('span')
  label.lang = 'id'
  node.append(mark, label)
  const marker = new Marker({ element: node })

  let pin: StationMark | null = null
  let quake: LatLon | null = null
  let others: LatLon[] = []
  let frame = 0

  function place() {
    if (!pin || !quake) return
    const size = { w: label.offsetWidth, h: label.offsetHeight }
    node.dataset.side = labelSide(map.project([pin.lon, pin.lat]), size, room(), map.project([quake.lon, quake.lat]), others.map(o => map.project([o.lon, o.lat])), node.dataset.side as Side | undefined)
  }
  map.on('moveend', place)

  function slideTo(to: StationMark) {
    const from = marker.getLngLat()
    const started = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - started) / SLIDE_MS)
      const share = 1 - (1 - t) ** 3
      marker.setLngLat([from.lng + (to.lon - from.lng) * share, from.lat + (to.lat - from.lat) * share])
      if (t < 1) frame = requestAnimationFrame(step)
    }
    step(started)
  }

  return {
    /** Moves over when another station turns out to be the first. */
    show(next: StationMark | null, of: LatLon | null, around: LatLon[]) {
      cancelAnimationFrame(frame)
      const before = pin
      pin = next
      quake = of
      others = around
      if (!next) return void marker.remove()
      node.dataset.recorded = String(next.recorded)
      node.setAttribute('aria-label', `${kind === 'first' ? 'First station' : 'Open station'}: ${next.label}`)
      label.textContent = next.label
      if (before && before.code !== next.code && !calm()) slideTo(next)
      else marker.setLngLat([next.lon, next.lat])
      if (!before) {
        delete node.dataset.side // hidden until the view has settled
        marker.addTo(map)
      }
      if (!map.isMoving()) place()
    },
  }
}
