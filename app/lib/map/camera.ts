/* How the camera follows a new earthquake: in to the quake, then outward with its rings. */

import { LngLat, type LngLatBoundsLike, type Map } from 'maplibre-gl'
import type { Quake } from '~/types/api'
import { unwrapped, type LatLon } from '~/lib/geo'
import { isFar } from '~/lib/quakeList'
import { viewAt, zoomFor, type Room, type View } from '~/lib/replay'

const NEAR = 6.2
/** Rings end a little inside the edge. */
const MARGIN = 1.12
/** Seconds the camera takes to make up most of its distance to where it should be. */
const LAG = 0.35

export interface Padding { top: number, right: number, bottom: number, left: number }
export const roomIn = ({ clientWidth: w, clientHeight: h }: HTMLElement, p: Padding): Room => ({ x: (w - p.left - p.right) / 2, y: (h - p.top - p.bottom) / 2 })

export function createCamera(map: Map, country: LngLatBoundsLike, room: () => Room, calm: () => boolean) {
  const whole = (): View => {
    // nothing fits for a moment while a window is being made smaller
    const { center, zoom } = map.cameraForBounds(country, { padding: 12 }) ?? { center: map.getCenter(), zoom: map.getZoom() }
    const { lat, lng: lon } = LngLat.convert(center!)
    return { center: { lat, lon }, zoom: zoom! }
  }
  const options = ({ center, zoom }: View) => ({ center: [center.lon, center.lat] as [number, number], zoom })
  /** The widest view: the country, or as much of the world around a quake far from it. */
  let widest: View
  let target: LatLon

  return {
    whole,
    /** Resolves when the camera has arrived, or was stopped. */
    async glideTo(quake: Quake) {
      target = unwrapped(quake)
      widest = isFar(quake) ? { ...whole(), center: target } : whole()
      const there = options({ center: target, zoom: NEAR })
      if (calm()) return void map.jumpTo(there)
      map.flyTo({ ...there, duration: 1800, minZoom: Math.min(widest.zoom, map.getZoom()) })
      await map.once('moveend')
    },
    /** One frame of moving outward so that a ring of `km` stays in view. Never moves in. */
    widen(km: number, seconds: number) {
      const from = map.getZoom()
      const step = calm() ? 1 : 1 - Math.exp(-seconds / LAG)
      const fitting = Math.min(NEAR, zoomFor(Math.max(1, km) * MARGIN, target, room()))
      const zoom = from + Math.min(0, Math.max(widest.zoom, fitting) - from) * step
      if (from - zoom > 0.0005) map.jumpTo(options(viewAt(zoom, target, NEAR, widest)))
    },
    /** The last move for rings that go on in real time. */
    showWidest: () => void map.easeTo({ ...options(widest), duration: calm() ? 0 : 2500 }),
    stop: () => void map.stop(),
  }
}
