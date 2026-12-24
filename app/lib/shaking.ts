/* The felt-intensity scale (MMI) and ground acceleration, in words. */

import type { StationShaking } from '~/types/api'

const NAMES = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

/* Short names: the key printed under BMKG's shaking maps.
   Meanings: translated from the Indonesian MMI table on BMKG's shaking impact sheet. */
const SCALE: [name: string, meaning: string][] = [
  ['', ''],
  ['Not felt', 'Not felt, except by a few people in unusual conditions.'],
  ['Weak', 'Felt by a few people. Light hanging objects swing.'],
  ['Weak', 'Felt clearly indoors, like a truck passing.'],
  ['Light', 'In daytime, felt by many. Crockery breaks, windows and doors rattle, walls creak.'],
  ['Moderate', 'Felt by almost everyone. Things are thrown about and poles sway visibly.'],
  ['Strong', 'Felt by everyone. Plaster falls and factory chimneys are damaged.'],
  ['Very strong', 'Light damage to well-built houses. Weaker buildings crack or collapse.'],
  ['Severe', 'Damage even to strong buildings. Walls can break away; chimneys and monuments fall.'],
  ['Violent', 'Strong buildings are bent and cracked, houses shift on foundations, pipes break.'],
  ['Extreme', 'Strong wooden buildings are wrecked, the ground splits and landslides occur.'],
]

export type MmiTone = 'hot' | 'warm' | 'low' | 'none'

export const mmiLabel = (lo: number, hi = lo) => (lo === hi ? NAMES[hi] ?? '?' : `${NAMES[lo] ?? '?'}–${NAMES[hi] ?? '?'}`)
export const mmiWord = (n: number) => SCALE[Math.min(n, 10)]?.[0] ?? ''
export const mmiMeaning = (n: number) => SCALE[Math.min(n, 10)]?.[1] ?? ''
/** Red starts where well-built houses are damaged. */
export const mmiTone = (n: number): MmiTone => (n >= 7 ? 'hot' : n >= 4 ? 'warm' : n >= 2 ? 'low' : 'none')

/** Strongest of the three directions, in gal; null when BMKG gave none. */
export function peakGal(s: StationShaking): number | null {
  const parts = [s.pgaEw, s.pgaNs, s.pgaUd].filter(v => v !== null)
  return parts.length ? Math.max(...parts) : null
}

export const formatGal = (v: number | null) => (v === null ? '—' : v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2))
