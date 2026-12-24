/* Reads BMKG's tsunami pictures, 320 x 240 pixels each: where one lies on Earth, and which parts of it are
   print (legend, labels, date) and not map. */

import { mercatorY, type LatLon } from '~/lib/geo'

/** What a canvas gives: four bytes a pixel. */
export interface Picture { width: number, height: number, data: Uint8ClampedArray }

/* ----- where the picture lies ----- */

/** Corners as [lon, lat], in MapLibre's order: top left, top right, bottom right, bottom left. */
type Corners = [[number, number], [number, number], [number, number], [number, number]]
export interface Frame { corners: Corners, perDegree: number }

export const mercatorDegrees = (lat: number) => (0.5 - mercatorY(lat)) * 360
export const latitude = (degrees: number) => (Math.atan(Math.exp((degrees * Math.PI) / 180)) * 360) / Math.PI - 90
/** `top` in Mercator's degrees. */
export function frameAt(west: number, top: number, perDegree: number, width: number, height: number): Frame {
  const [east, north, south] = [west + width / perDegree, latitude(top), latitude(top - height / perDegree)]
  return { perDegree, corners: [[west, north], [east, north], [east, south], [west, south]] }
}

/** Degrees between two lines of BMKG's grid. It has used 2, 5, 10, 25, 35 and 50 so far. */
export const STEPS = [1, 2, 3, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]
export const typical = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1]!

/** The red star on the epicentre, or null when it is not there in one piece. */
function findStar({ width, height, data }: Picture): { x: number, y: number } | null {
  let [n, sx, sy, west, east, north, south] = [0, 0, 0, width, 0, height, 0]
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      if (data[i]! < 200 || data[i + 1]! > 70 || data[i + 2]! > 70) continue
      n++
      sx += x
      sy += y
      west = Math.min(west, x)
      east = Math.max(east, x)
      north = Math.min(north, y)
      south = Math.max(south, y)
    }
  }
  return n >= 30 && n <= 50 && east - west < 14 && south - north < 14 ? { x: sx / n + 0.5, y: sy / n + 0.5 } : null
}

/** For each column and row, how many lone white dots it holds: BMKG's grid is dotted. */
export function countDots({ width, height, data }: Picture) {
  const white = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return data[i]! > 200 && data[i + 1]! > 200 && data[i + 2]! > 200
  }
  const columns = new Array<number>(width).fill(0)
  const rows = new Array<number>(height).fill(0)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (!white(x, y)) continue
      if (!white(x, y - 1) && !white(x, y + 1)) columns[x]!++
      if (!white(x - 1, y) && !white(x + 1, y)) rows[y]!++
    }
  }
  return { columns, rows }
}

/** Where the picture lies: the star gives the place, the grid the scale. The grid must then fall on whole
    degrees both ways; when it does not, or two scales fit alike, the answer is null and nothing is drawn. */
export function locate(picture: Picture, epicentre: LatLon): Frame | null {
  const { width, height } = picture
  const star = findStar(picture)
  if (!star) return null
  const { columns, rows } = countDots(picture)
  const middle = mercatorDegrees(epicentre.lat)
  const [quietColumn, quietRow] = [typical(columns), typical(rows)]

  /** The mean of the dots along the lines this scale predicts, 0 when too few lie in the picture. */
  function fit(step: number, perDegree: number): number {
    const strength = (counts: number[], quiet: number, at: (degrees: number) => number, from: number, to: number) => {
      let [sum, n] = [0, 0]
      for (let line = Math.ceil(from / step) * step; line <= to; line += step) {
        const p = Math.floor(at(line))
        if (p < 3 || p > counts.length - 4) continue
        sum += Math.max(counts[p - 1]!, counts[p]!, counts[p + 1]!) - quiet
        n++
      }
      return n >= 2 ? sum / n : 0
    }
    const across = strength(columns, quietColumn, lon => star!.x + (lon - epicentre.lon) * perDegree, epicentre.lon - star!.x / perDegree, epicentre.lon + (width - star!.x) / perDegree)
    const down = strength(rows, quietRow, lat => star!.y + (middle - mercatorDegrees(lat)) * perDegree, latitude(middle - (height - star!.y) / perDegree), latitude(middle + star!.y / perDegree))
    return Math.min(across / height, down / width)
  }

  const tried: { perDegree: number, score: number }[] = []
  for (const step of STEPS) {
    for (let gap = 50; gap <= 130; gap += 0.25) tried.push({ perDegree: gap / step, score: fit(step, gap / step) })
  }
  const best = Math.max(...tried.map(t => t.score))
  if (best < 0.1) return null
  const like = (a: number, b: number) => Math.abs(a / b - 1) < 0.02
  const top = tried.find(t => t.score === best)!.perDegree
  if (tried.some(t => t.score > best * 0.8 && !like(t.perDegree, top))) return null
  const equal = tried.filter(t => t.score > best * 0.98 && like(t.perDegree, top))
  const perDegree = equal.reduce((sum, t) => sum + t.perDegree, 0) / equal.length

  return frameAt(epicentre.lon - star.x / perDegree, middle + star.y / perDegree, perDegree, width, height)
}

/* ----- what is print and not map ----- */

/** Degree labels stand along the left and the top, date and copyright along the bottom. */
export const EDGE = { left: 28, top: 16, right: 3, bottom: 14 }
/** The legend's box, the same in every picture BMKG has published: its grey border and the middle of its three samples. */
const BOX = { left: 4, top: 4, bottom: 41, sample: 31 }
const LEGENDS = {
  height: { right: 155, samples: [14, 62, 116] },
  warning: { right: 287, samples: [14, 97, 190] },
} as const
const MARGIN = 4

type LegendKind = keyof typeof LEGENDS

/** Whether the legend is where we cut it out. If not, BMKG changed its pictures and none of them can be read. */
export function legendThere({ width, height, data }: Picture, kind: LegendKind): boolean {
  if (width !== 320 || height !== 240) return false
  const { right, samples } = LEGENDS[kind]
  const at = (x: number, y: number) => { const i = (y * width + x) * 4; return [data[i]!, data[i + 1]!, data[i + 2]!] as const }
  let [border, length] = [0, 0]
  const look = (x: number, y: number) => {
    length++
    if (at(x, y).every(v => Math.abs(v - 160) < 16)) border++
  }
  for (let x = BOX.left; x <= right; x++) { look(x, BOX.top); look(x, BOX.bottom) }
  for (let y = BOX.top; y <= BOX.bottom; y++) { look(BOX.left, y); look(right, y) }
  const [red, orange, yellow] = samples.map(x => at(x, BOX.sample))
  const like = (colour: readonly number[], green: number) => colour[0]! > 235 && Math.abs(colour[1]! - green) < 24 && colour[2]! < 90
  return border / length > 0.9 && like(red!, 55) && like(orange!, 188) && like(yellow!, 255)
}

const softly = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }

/** Which pixels are map, not legend or printed edge. */
export function readable({ width, height }: Picture, legend: LegendKind): Uint8Array {
  const open = new Uint8Array(width * height)
  for (let y = 0, p = 0; y < height; y++) for (let x = 0; x < width; x++, p++) if (toEdges(x, y, width, height, legend).every(n => n > 0)) open[p] = 1
  return open
}

/** Pixels to where the map ends: left, top, right, bottom and the legend. 1 is the last of the map. */
function toEdges(x: number, y: number, width: number, height: number, legend: LegendKind) {
  const [beside, below] = [x - LEGENDS[legend].right - MARGIN, y - BOX.bottom - MARGIN]
  return [x - EDGE.left + 1, y - EDGE.top + 1, width - EDGE.right - x, height - EDGE.bottom - y, beside > 0 && below > 0 ? Math.hypot(beside, below) : Math.max(beside, below)]
}

/** Pixels over which a layer fades towards an end of the map: few where nothing is drawn there, many where BMKG's colour
    runs into it, as in a close-up. There the sea goes on beyond the picture and must not look as if it stopped. The
    legend lies on the map, so towards it a few are enough. */
const [LEAST, MOST, LEGEND] = [12, 88, 20]
/** This share of the last RIM pixels coloured takes the whole of it. */
const [FULL, RIM] = [0.3, 3]
/** From this share on the map counts as cut off. */
const CUT = 0.05

/** How strongly each pixel may be drawn, from 0 where the map ends; and whether the sea goes on beyond it. `coloured`: for
    a pixel, whether the layer has colour there, or null where that cannot be told. */
export function fadeOf({ width, height }: Picture, legend: LegendKind, coloured: (p: number) => boolean | null): { fade: Float32Array, cut: boolean } {
  const [seen, all] = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]
  const each = (look: (p: number, ends: number[]) => void) => {
    for (let y = 0, p = 0; y < height; y++) {
      for (let x = 0; x < width; x++, p++) {
        const ends = toEdges(x, y, width, height, legend)
        if (ends.every(n => n > 0)) look(p, ends)
      }
    }
  }
  each((p, ends) => {
    if (!ends.some(n => n <= RIM)) return
    const is = coloured(p)
    if (is !== null) ends.forEach((n, side) => { if (n <= RIM) { all[side]!++; if (is) seen[side]!++ } })
  })
  const share = seen.map((n, side) => (all[side] ? n / all[side]! : 0))
  const soft = share.map((part, side) => side === 4 ? LEGEND : LEAST + (MOST - LEAST) * Math.min(1, part / FULL))
  const fade = new Float32Array(width * height)
  each((p, ends) => { fade[p] = ends.reduce((product, n, side) => product * softly(n / soft[side]!), 1) })
  return { fade, cut: share.some(part => part > CUT) }
}

/** The pixels of the red star, with the pink where it meets its white outline. */
export function starPixels(base: Picture): number[] {
  const { width, height, data } = base
  const star = findStar(base)
  if (!star) return []
  const pixels: number[] = []
  const [left, top] = [Math.floor(star.x) - 12, Math.floor(star.y) - 12]
  for (let y = Math.max(1, top); y < Math.min(height - 1, top + 25); y++) {
    for (let x = Math.max(1, left); x < Math.min(width - 1, left + 25); x++) {
      const p = y * width + x
      if (data[p * 4]! > 200 && data[p * 4]! - data[p * 4 + 1]! > 20) pixels.push(p)
    }
  }
  return pixels
}
