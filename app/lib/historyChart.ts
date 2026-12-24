/* The chart of a station's past quakes: date across, magnitude up, and how strongly each shook this place. */

import type { PastShaking } from './stationHistory'

export const HEIGHT = 216
/** Room for the magnitudes at the left, the dates below, and whole dots at the other edges. */
export const EDGE = { left: 34, right: 18, top: 26, bottom: 32 }
const DAY = 86_400e3
const SHORTEST = 30 * DAY
/** Dots nearer than this share of touching are moved apart, so every number can be read. */
const APART = 0.9
const STEPS = [1, 2, 3, 6, 12, 24, 60] // months between two ticks

export interface Dot { past: PastShaking, mmi: number, x: number, y: number, r: number, shade: number, strong: boolean }
export interface HistoryPlot { dots: Dot[], magnitudes: { value: number, y: number }[], dates: { time: number, x: number, label: string }[] }

/** Share of ink in a dot, by MMI level. The step from III to IV is the widest: there the number turns from dark on light to light on dark. */
const SHADES = [0.14, 0.26, 0.38, 0.7, 0.78, 0.86, 0.93, 1]
const shadeOf = (mmi: number) => SHADES[Math.min(SHADES.length, Math.max(1, Math.round(mmi))) - 1]!
const radiusOf = (mmi: number) => 8.5 + 1.5 * Math.min(8, Math.max(1, mmi))

/** First days of the month in western Indonesia, no more than fit. */
function dateTicks(from: number, to: number, most: number) {
  const months = (time: number) => {
    const d = new Date(time + 7 * 3600e3)
    return d.getUTCFullYear() * 12 + d.getUTCMonth()
  }
  const [first, last] = [months(from) + 1, months(to)]
  const step = STEPS.find(s => (last - first) / s < most) ?? 120
  const ticks: { time: number, label: string }[] = []
  for (let m = Math.ceil(first / step) * step; m <= last; m += step) {
    const time = Date.UTC(Math.floor(m / 12), m % 12) - 7 * 3600e3
    ticks.push({ time, label: step >= 12 ? String(Math.floor(m / 12)) : new Date(time + 7 * 3600e3).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) })
  }
  return ticks
}

/** Only quakes with both a magnitude and an intensity have a place in it. Null when that leaves fewer than two. */
export function historyPlot(past: PastShaking[], width: number): HistoryPlot | null {
  const known = past.flatMap(p => (p.mmi === null || p.quake.mag === null ? [] : [{ past: p, mmi: p.mmi, mag: p.quake.mag, time: Date.parse(p.quake.time) }]))
  if (known.length < 2) return null

  const times = known.map(k => k.time)
  const middle = (Math.min(...times) + Math.max(...times)) / 2
  const span = Math.max(SHORTEST, Math.max(...times) - Math.min(...times))
  const [from, to] = [middle - span / 2, middle + span / 2]
  const low = Math.floor(Math.min(...known.map(k => k.mag)) - 0.05)
  const high = Math.ceil(Math.max(...known.map(k => k.mag)) + 0.05)
  const inset = 14 // whole dots at both ends
  const x = (time: number) => EDGE.left + inset + ((time - from) / (to - from)) * (width - EDGE.left - EDGE.right - 2 * inset)
  const y = (mag: number) => EDGE.top + ((high - mag) / (high - low)) * (HEIGHT - EDGE.top - EDGE.bottom)

  const dots = known
    .map(({ past: p, mmi, mag, time }): Dot => ({ past: p, mmi, x: x(time), y: y(mag), r: radiusOf(mmi), shade: shadeOf(mmi), strong: mmi >= 3.5 }))
    .sort((a, b) => a.x - b.x)
  // side by side, by no more than it takes: the height always stays true
  for (let round = 0; round < 20; round += 1) {
    for (const [i, a] of dots.entries()) {
      for (const b of dots.slice(i + 1)) {
        const dy = b.y - a.y
        const push = (Math.sqrt(Math.max(0, ((a.r + b.r) * APART) ** 2 - dy ** 2)) - (b.x - a.x)) / 2
        if (push <= 0) continue
        a.x = Math.max(EDGE.left, a.x - push)
        b.x = Math.min(width - b.r, b.x + push)
      }
    }
  }
  return {
    dots: dots.sort((a, b) => b.r - a.r), // small ones over large ones
    magnitudes: Array.from({ length: high - low + 1 }, (_, i) => ({ value: low + i, y: y(low + i) })),
    dates: dateTicks(from, to, width < 420 ? 3 : 5).map(t => ({ ...t, x: x(t.time) })).filter(t => t.x > EDGE.left + 20 && t.x < width - 20),
  }
}

/** The dot whose centre is nearest, within reach of a finger. */
export function nearestDot(dots: Dot[], x: number, y: number, reach = 28): Dot | null {
  const far = (d: Dot) => Math.hypot(d.x - x, d.y - y)
  const best = dots.reduce<Dot | null>((a, b) => (a && far(a) <= far(b) ? a : b), null)
  return best && far(best) <= reach ? best : null
}
