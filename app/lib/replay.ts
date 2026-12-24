/* The rings shown when a new earthquake arrives. BMKG publishes two or three minutes after the event,
   when the first wave is already some 1,000 km away, so the spreading is replayed fast. For a strong
   quake the replay catches up with the real waves and goes on in real time. */

import type { Quake } from '~/types/api'
import { mercatorY, type LatLon } from './geo'
import { WAVE_SECONDS, wavefront } from './wavefront'

/** From here on the rings end in real time, and the quake may interrupt a weaker one. */
export const STRONG = 5
/** How long the replay lasts, in ms. */
export const REPLAY_MS = 5000

export interface Rings {
  p: number
  s: number
  /** 1 when fresh, 0 when gone. */
  strength: number
  /** Running faster than real time. */
  fast: boolean
}

const between = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** 1 at first, 0 once the waves have crossed the country. */
export const fading = (age: number) => between(2 - (2 * age) / WAVE_SECONDS, 0, 1)
/** Stronger quakes are felt farther, so their rings go farther before they are gone. */
const farthest = (mag: number | null) => between(300 * (mag ?? 0) - 400, 200, 1100)

/** Seconds after the quake until its P wave has come `km` far. */
function secondsTo(km: number, radii: ReturnType<typeof wavefront>): number {
  let seconds = 0
  while (seconds < WAVE_SECONDS && radii(seconds).p < km) seconds += 0.5
  return seconds
}

/** Returns rings(elapsed ms, age of the quake in s); null once they are gone. */
export function replay({ mag, depth }: Pick<Quake, 'mag' | 'depth'>) {
  const radii = wavefront(depth)
  const surface = secondsTo(1, radii) // a deep quake's waves need up to a minute to come up
  const end = secondsTo(farthest(mag), radii)
  const strong = (mag ?? 0) >= STRONG

  return (elapsed: number, age: number): Rings | null => {
    const t = elapsed / REPLAY_MS
    if (strong && age < WAVE_SECONDS) {
      const eased = t < 1 ? t * t * (3 - 2 * t) : 1
      return { ...radii(surface + (age - surface) * eased), strength: fading(age), fast: t < 1 }
    }
    if (t >= 1) return null
    return { ...radii(surface + (end - surface) * t), strength: between(1.6 * (1 - t), 0, 1), fast: true }
  }
}

/** The one ring shown when motion is unwelcome: where the first wave ends up. */
export const stillRing = (rings: ReturnType<typeof replay>, age: number): Rings => ({ ...rings(REPLAY_MS - 1, age)!, s: 0, strength: 1 })

/* ----- several earthquakes at once ----- */

export const strongest = (a: Quake | null, b: Quake): Quake => (a && (a.mag ?? 0) > (b.mag ?? 0) ? a : b)
export const interrupts = (next: Quake, current: Quake) => (next.mag ?? 0) >= STRONG && (next.mag ?? 0) >= (current.mag ?? 0) + 0.5

/* ----- where the camera stands ----- */

export interface View { center: LatLon, zoom: number }
/** Half the width and height of the uncovered part of the map, in pixels. */
export interface Room { x: number, y: number }

const TILE = 512
const EARTH_KM = 6371

/** The zoom at which everything within `km` of a place just fits. Away from the equator Mercator stretches
    distances, more so toward the pole, so the side nearest the pole decides. */
export function zoomFor(km: number, { lat }: Pick<LatLon, 'lat'>, room: Room): number {
  const angle = Math.min(km / EARTH_KM, Math.PI / 2)
  const degrees = (angle * 180) / Math.PI
  const tall = Math.max(...[lat - degrees, lat + degrees].map(edge => Math.abs(mercatorY(edge) - mercatorY(lat))))
  const wide = Math.asin(Math.min(1, Math.sin(angle) / Math.cos((lat * Math.PI) / 180))) / (2 * Math.PI)
  return Math.log2(Math.min(room.x / wide, room.y / tall) / TILE)
}

/** Centred on the quake while close; moved inward on the way out, so that at its widest it shows `widest` and no more. */
export function viewAt(zoom: number, quake: LatLon, near: number, widest: View): View {
  const out = near > widest.zoom ? between((near - zoom) / (near - widest.zoom), 0, 1) ** 4 : 1
  return {
    zoom: Math.max(zoom, widest.zoom),
    center: { lat: quake.lat + (widest.center.lat - quake.lat) * out, lon: quake.lon + (widest.center.lon - quake.lon) * out },
  }
}
