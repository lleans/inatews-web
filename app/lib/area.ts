/* The area alert: which quakes someone wants to be told about. */

import type { Quake } from '~/types/api'
import { haversine, unwrap, type LatLon } from './geo'

/** How far "near me" reaches. */
export const NEAR_KM = 300

export interface Box { west: number, south: number, east: number, north: number }
export type Area = { kind: 'near' } & LatLon | { kind: 'box' } & Box

export interface AreaAlert { area: Area, minMag: number }

/** "M3.5+" */
export const fromMag = (min: number) => `M${min}+`

export function inArea(area: Area, place: LatLon): boolean {
  if (area.kind === 'near') return haversine(area, place) <= NEAR_KM
  const lon = unwrap(place.lon, (area.west + area.east) / 2)
  return lon >= area.west && lon <= area.east && place.lat >= area.south && place.lat <= area.north
}

/** A quake with no magnitude yet does not match; it is checked again when BMKG adds one. */
export const matches = (alert: AreaAlert, quake: Quake) => quake.mag !== null && quake.mag >= alert.minMag && inArea(alert.area, quake)

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

/** What was saved, or null when it is missing or not usable. */
export function parseAlert(text: string | null): AreaAlert | null {
  try {
    const saved = JSON.parse(text ?? 'null') as AreaAlert | null
    if (!saved || !num(saved.minMag)) return null
    const a = saved.area
    const usable = a?.kind === 'near' ? [a.lat, a.lon].every(num) : a?.kind === 'box' && [a.west, a.south, a.east, a.north].every(num)
    return usable ? saved : null
  } catch {
    return null
  }
}

/** The outline to draw on the map, as [lon, lat] corners. */
export const boxRing = (b: Box): [number, number][] => [[b.west, b.south], [b.east, b.south], [b.east, b.north], [b.west, b.north], [b.west, b.south]]
