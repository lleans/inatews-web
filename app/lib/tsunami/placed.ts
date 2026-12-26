/* A field with its place on Earth, and how two of them fit together. */

import { mercatorY, type LatLon } from '~/lib/geo'
import { BYTES, readField, type Field } from './field'
import type { Frame } from './picture'

export interface PlacedField {
  field: Field
  frame: Frame
  /** A wider map of the same sea, drawn where this one ends. */
  around?: PlacedField
}

/** Left, top, width and height on MapLibre's world of 0 to 1. */
export type Box = [number, number, number, number]
export const boxOf = ({ field: { width, height }, frame: { perDegree, corners: [[west, north]] } }: PlacedField): Box =>
  [(west + 180) / 360, mercatorY(north), width / perDegree / 360, height / perDegree / 360]

const smooth = (from: number, to: number, v: number) => { const t = Math.max(0, Math.min(1, (v - from) / (to - from))); return t * t * (3 - 2 * t) }

/** Our lines of arrival are only drawn where BMKG's model has the sea rise, and fade with its colour: from the first of
    these values to the second. And they fade with time, to LATE of their strength between these minutes. */
export const [RISING, TIRING, LATE] = [[0.05, 0.6], [60, 540], 0.35] as const
/** Without BMKG's map: gone between these minutes. */
export const ALONE = [90, 300] as const
/** How strongly a line of that many minutes is drawn at a place: what the shader does, for the names on the lines. */
export function lineStrength(height: PlacedField | null, { lat, lon }: LatLon, minutes: number): number {
  if (!height) return 1 - smooth(...ALONE, minutes)
  let [value, solid] = [0, 0]
  for (const placed of [height, height.around]) {
    if (!placed) continue
    const [left, top, wide, high] = boxOf(placed)
    const { width, height: rows, data } = placed.field
    const [x, y] = [Math.floor((((lon + 180) / 360 - left) / wide) * width), Math.floor(((mercatorY(lat) - top) / high) * rows)]
    if (x < 0 || y < 0 || x >= width || y >= rows) continue
    const { value: there, cover } = readField(placed.field, y * width + x)
    const share = (1 - solid) * cover * (data[(y * width + x) * BYTES + 2]! / 255)
    value += there * share
    solid += share
  }
  return smooth(...RISING, solid ? value / solid : 0) * solid * (1 - (1 - LATE) * smooth(...TIRING, minutes))
}

/** On screen, how large a pixel of BMKG's picture may grow before all that is drawn on the sea fades: it must not look surveyed. */
const [LARGE, TOO_LARGE] = [28, 70]
/** The zooms between which it goes: on BMKG's map, and on the wider one around it, or without one the same again. Without
    BMKG's map the cells of our own calculation, `step` degrees wide, stand for its pixels. */
export function fadingOf(height: PlacedField | null, step = 1) {
  const own = height?.frame.perDegree ?? 1 / step
  return [own, height?.around?.frame.perDegree ?? own].map(perDegree => [LARGE, TOO_LARGE].map(pixel => Math.log2((pixel * 360 * perDegree) / 512))) as [[number, number], [number, number]]
}
/** How much is left on each at a zoom. */
export const opacityAt = (zoom: number, height: PlacedField | null, step?: number) =>
  fadingOf(height, step).map(([from, gone]) => Math.max(0, Math.min(1, (gone - zoom) / (gone - from)))) as [number, number]

/** How much wider a map must be to add anything. */
const WIDER = 1.1
/** Two maps tell the same when the sea they share differs by less than this on average, of a class of BMKG's. Two maps
    of one tsunami differed by at most 0.15 so far, those of different ones by 0.33 and more wherever both had colour. */
const SAME = 0.25
const LEAST = 20

/** Whether `wide` shows more of the sea than `close`, and the same where they overlap. BMKG calculates some events
    twice, and a map of another calculation must not continue this one. */
export function continues(wide: PlacedField, close: PlacedField): boolean {
  if (close.frame.perDegree < wide.frame.perDegree * WIDER) return false
  const [from, onto] = [boxOf(wide), boxOf(close)]
  const [a, b] = [wide.field, close.field]
  let [apart, shared] = [0, 0]
  for (let y = 0; y < a.height; y++) {
    const row = Math.floor(((from[1] + ((y + 0.5) / a.height) * from[3] - onto[1]) / onto[3]) * b.height)
    if (row < 0 || row >= b.height) continue
    for (let x = 0; x < a.width; x++) {
      const col = Math.floor(((from[0] + ((x + 0.5) / a.width) * from[2] - onto[0]) / onto[2]) * b.width)
      if (col < 0 || col >= b.width) continue
      const [one, other] = [readField(a, y * a.width + x), readField(b, row * b.width + col)]
      if (!one.cover || !other.cover) continue
      apart += Math.abs(one.value - other.value)
      shared++
    }
  }
  return shared >= LEAST && apart / shared < SAME
}
