/* Source-mechanism maths. No DOM, so it can be checked outside the browser.
   Axes are north, east, down (Aki & Richards). BMKG's text file prints its tensor in up, south, east
   (r, t, p); the drawing uses the fault-plane angles, which carry no axis convention. */

import type { NodalPlane } from '~/types/api'

const RAD = Math.PI / 180

interface Tensor { xx: number, yy: number, zz: number, xy: number, xz: number, yz: number }
export type Point = [x: number, y: number]
export type SlipKind = 'thrust' | 'normal' | 'strike' | 'oblique-thrust' | 'oblique-normal'

/** Unit double couple for one fault plane (Aki & Richards, box 4.4). */
export function fromPlane({ strike, dip, rake }: NodalPlane): Tensor {
  const f = strike * RAD, d = dip * RAD, l = rake * RAD
  const { sin, cos } = Math
  return {
    xx: -(sin(d) * cos(l) * sin(2 * f) + sin(2 * d) * sin(l) * sin(f) ** 2),
    yy: sin(d) * cos(l) * sin(2 * f) - sin(2 * d) * sin(l) * cos(f) ** 2,
    zz: sin(2 * d) * sin(l),
    xy: sin(d) * cos(l) * cos(2 * f) + 0.5 * sin(2 * d) * sin(l) * sin(2 * f),
    xz: -(cos(d) * cos(l) * cos(f) + cos(2 * d) * sin(l) * sin(f)),
    yz: -(cos(d) * cos(l) * sin(f) - cos(2 * d) * sin(l) * cos(f)),
  }
}

/** Lower-hemisphere equal-area: takeoff angle from straight down -> radius, 1 at the horizontal. */
export const radiusOf = (takeoff: number) => Math.SQRT2 * Math.sin(takeoff / 2)
const xy = (azimuth: number, r: number): Point => [r * Math.sin(azimuth), -r * Math.cos(azimuth)]

/** First P motion towards azimuth/takeoff (radians): > 0 pushes away from the source. */
export function radiation(m: Tensor, azimuth: number, takeoff: number): number {
  const n = Math.sin(takeoff) * Math.cos(azimuth), e = Math.sin(takeoff) * Math.sin(azimuth), z = Math.cos(takeoff)
  return m.xx * n * n + m.yy * e * e + m.zz * z * z + 2 * (m.xy * n * e + m.xz * n * z + m.yz * e * z)
}

/**
 * Outline of the compressional (shaded) part of the beachball, unit radius, y down.
 * Along one azimuth the radiation is a quadratic in tan(takeoff), so it changes sign at most twice.
 * The two boundary curves are drawn with the even-odd rule: a point is shaded when it lies beyond an
 * even number of sign changes from a positive centre, or an odd number from a negative one.
 */
export function shading(m: Tensor, samples = 720): { curves: [Point[], Point[]], rim: boolean } {
  const size = Math.max(...Object.values(m).map(Math.abs)) || 1
  const c = Math.abs(m.zz) < 1e-6 * size ? 1e-6 * size : m.zz; // a vertical strike-slip has 0 at the centre
  const curves: [Point[], Point[]] = [[], []]
  for (let k = 0; k < samples; k += 1) {
    const az = (k / samples) * 2 * Math.PI
    const n = Math.cos(az), e = Math.sin(az)
    const a = m.xx * n * n + m.yy * e * e + 2 * m.xy * n * e
    const b = 2 * (m.xz * n + m.yz * e)
    let roots: number[] = []
    const disc = b * b - 4 * a * c
    if (disc > 0) {
      const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(disc)) / 2
      roots = [q / a, c / q]
    }
    const radii = roots.filter((t) => t > 0 && Number.isFinite(t)).map((t) => radiusOf(Math.atan(t))).sort((p, q) => p - q)
    curves[0].push(xy(az, radii[0] ?? 1))
    curves[1].push(xy(az, radii[1] ?? 1))
  }
  return { curves, rim: c > 0 }
}

/** Trace of a fault plane on the lower hemisphere, as [x, y] points on the unit circle. */
export function planeTrace({ strike, dip }: Pick<NodalPlane, 'strike' | 'dip'>, samples = 90): Point[] {
  const f = strike * RAD, d = dip * RAD
  return Array.from({ length: samples + 1 }, (_, i) => {
    const a = (i / samples) * Math.PI; // angle within the plane, from the strike direction downwards
    const n = Math.cos(a) * Math.cos(f) - Math.sin(a) * Math.cos(d) * Math.sin(f)
    const e = Math.cos(a) * Math.sin(f) + Math.sin(a) * Math.cos(d) * Math.cos(f)
    const z = Math.sin(a) * Math.sin(d)
    return xy(Math.atan2(e, n), radiusOf(Math.acos(Math.min(1, z))))
  })
}

/* ---------- movement type, from the rake ---------- */

/** Within 30 degrees of pure sideways or pure up/down counts as that type; in between is oblique. */
export function rakeKind(rake: number): SlipKind {
  const r = ((((rake + 180) % 360) + 360) % 360) - 180
  const a = Math.abs(r)
  if (a <= 30 || a >= 150) return 'strike'
  if (a >= 60 && a <= 120) return r > 0 ? 'thrust' : 'normal'
  return r > 0 ? 'oblique-thrust' : 'oblique-normal'
}

/** Both possible planes describe one movement; when their labels differ, it is a mix. */
export function movementKind(planes: [NodalPlane, NodalPlane]): SlipKind {
  const [a, b] = [rakeKind(planes[0].rake), rakeKind(planes[1].rake)]
  if (a === b) return a
  const up = planes.reduce((s, p) => s + Math.sin(p.rake * RAD), 0)
  return up >= 0 ? 'oblique-thrust' : 'oblique-normal'
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
export const compass = (deg: number): string => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]!
