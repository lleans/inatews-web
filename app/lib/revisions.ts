/* What BMKG's revision log says, turned into points, meaningful steps and movement. */

import type { Revision } from '~/types/api'
import { formatMag, round1 } from './format'
import { haversine, type LatLon } from './geo'

/** One calculation. `t` is minutes after the quake, `ms` the clock time. */
export interface RevisionPoint extends Omit<Revision, 'at' | 'minutesAfter'> { ms: number, t: number }

/** Either a step worth telling, or a run of calculations that changed little. */
export type RevisionStep = { point: RevisionPoint, changes: string[] } | { quiet: RevisionPoint[] }

/**
 * One point per calculation time, oldest first.
 * The log repeats timestamps and its "+OT" column is sometimes out of order, so the origin is taken
 * as the median of (timestamp - OT) and every time on the axis is measured from that one origin.
 */
export function revisionPoints(rows: Revision[], quakeTime: string): RevisionPoint[] {
  const origins = rows.filter(r => r.minutesAfter > 0)
    .map(r => Date.parse(r.at) - r.minutesAfter * 60e3).sort((a, b) => a - b)
  const origin = origins[origins.length >> 1] ?? Date.parse(quakeTime)
  const byTime = new Map<number, RevisionPoint>()
  for (const { at, minutesAfter, ...values } of rows) {
    const ms = Date.parse(at)
    let t = (ms - origin) / 60e3
    if (Math.abs(minutesAfter - t) <= 0.1) t = minutesAfter
    if (!(t > 0)) continue
    // several lines at one instant: BMKG's last line with a magnitude wins
    const prev = byTime.get(ms)
    if (!prev || values.mag !== null || prev.mag === null) byTime.set(ms, { ...values, ms, t })
  }
  return [...byTime.values()].sort((a, b) => a.ms - b.ms)
}

const DIRECTIONS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']

export function moved(a: LatLon, b: LatLon): { km: number, direction: string } {
  const east = (b.lon - a.lon) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180)
  const bearing = ((Math.atan2(east, b.lat - a.lat) * 180) / Math.PI + 360) % 360
  return { km: haversine(a, b), direction: DIRECTIONS[Math.round(bearing / 45) % 8]! }
}

/** The position, or null when this line of the log has none. */
export const placeOf = (p: { lat: number | null, lon: number | null }): LatLon | null =>
  (p.lat === null || p.lon === null ? null : { lat: p.lat, lon: p.lon })

export const formatKm = (km: number) => (km < 10 ? km.toFixed(km < 1 ? 1 : 0) : Math.round(km).toString())

/**
 * Steps where something a reader would care about changed, compared with what was last listed:
 * magnitude by 0.1, depth by 5 km, location by 5 km, a new way of measuring, or an analyst taking over.
 */
export function revisionSteps(points: RevisionPoint[]): RevisionStep[] {
  const out: RevisionStep[] = []
  const seenTypes = new Set<string>()
  let told: RevisionPoint | null = null // the values the reader was last told, one field at a time
  let quiet: RevisionPoint[] = []

  for (const p of points) {
    const changes: string[] = []
    const newType = p.mag !== null && p.magType && !seenTypes.has(p.magType)
    const tell: Partial<RevisionPoint> = {}

    if (!told) {
      changes.push(p.mag !== null ? `First estimate: M${formatMag(p.mag)}` : 'First location, no magnitude yet')
      if (p.depth !== null) changes.push(`${Math.round(p.depth)} km deep`)
      if (p.manual) changes.push('checked by an analyst')
    } else {
      if (p.manual !== told.manual) {
        changes.push(p.manual ? 'An analyst checked it' : 'Back to an automatic estimate')
        tell.manual = p.manual
      }
      if (p.mag !== null) {
        const jump = told.mag !== null && Math.abs(round1(p.mag) - round1(told.mag)) >= 0.099
        if (told.mag === null) changes.push(`First magnitude: M${formatMag(p.mag)}`)
        else if (jump) changes.push(`Magnitude ${formatMag(told.mag)} → ${formatMag(p.mag)}${p.magType !== told.magType ? `, now measured as ${p.magType}` : ''}`)
        else if (newType) changes.push(`Now also measured as ${p.magType}: M${formatMag(p.mag)}`)
        if (told.mag === null || jump || newType) Object.assign(tell, { mag: p.mag, magType: p.magType })
      }
      if (p.depth !== null && told.depth !== null && Math.abs(p.depth - told.depth) >= 5) {
        changes.push(`Depth ${Math.round(told.depth)} → ${Math.round(p.depth)} km`)
        tell.depth = p.depth
      }
      const [from, to] = [placeOf(told), placeOf(p)]
      if (from && to) {
        const move = moved(from, to)
        if (move.km >= 5) {
          changes.push(`Location moved ${formatKm(move.km)} km ${move.direction}`)
          Object.assign(tell, to)
        }
      }
    }

    if (p.mag !== null && p.magType) seenTypes.add(p.magType)
    if (!changes.length) {
      quiet.push(p)
      continue
    }
    if (quiet.length) out.push({ quiet })
    quiet = []
    out.push({ point: p, changes })
    if (told) Object.assign(told, tell)
    else told = { ...p }
  }
  if (quiet.length) out.push({ quiet })
  return out
}

export function formatMinutes(t: number): string {
  if (t < 60) return `${t.toFixed(1)} min`
  const total = Math.round(t)
  if (total < 1440) return `${Math.floor(total / 60)} h${total % 60 ? ` ${total % 60} min` : ''}`
  return `${(total / 1440).toFixed(1)} days`
}
