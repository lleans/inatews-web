/* Reads BMKG's tsunami pictures, 320 x 240 pixels each: where one lies on Earth, and which parts of it are
   print (legend, labels, date) and not map. */

import { mercatorY, type LatLon } from '~/lib/geo'

/** What a canvas gives: four bytes a pixel. */
export interface Picture { width: number, height: number, data: Uint8ClampedArray }

/* ----- where the picture lies ----- */

/** Corners as [lon, lat], in MapLibre's order: top left, top right, bottom right, bottom left. */
type Corners = [[number, number], [number, number], [number, number], [number, number]]
export interface Frame { corners: Corners, perDegree: number }

const mercatorDegrees = (lat: number) => (0.5 - mercatorY(lat)) * 360
const latitude = (degrees: number) => (Math.atan(Math.exp((degrees * Math.PI) / 180)) * 360) / Math.PI - 90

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
function countDots({ width, height, data }: Picture) {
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
  const typical = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1]!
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
  for (const step of [1, 2, 5, 10, 25, 50]) {
    for (let gap = 50; gap <= 130; gap += 0.25) tried.push({ perDegree: gap / step, score: fit(step, gap / step) })
  }
  const best = Math.max(...tried.map(t => t.score))
  if (best < 0.1) return null
  const like = (a: number, b: number) => Math.abs(a / b - 1) < 0.02
  const top = tried.find(t => t.score === best)!.perDegree
  if (tried.some(t => t.score > best * 0.8 && !like(t.perDegree, top))) return null
  const equal = tried.filter(t => t.score > best * 0.98 && like(t.perDegree, top))
  const perDegree = equal.reduce((sum, t) => sum + t.perDegree, 0) / equal.length

  const [west, east] = [epicentre.lon - star.x / perDegree, epicentre.lon + (width - star.x) / perDegree]
  const [north, south] = [latitude(middle + star.y / perDegree), latitude(middle - (height - star.y) / perDegree)]
  return { perDegree, corners: [[west, north], [east, north], [east, south], [west, south]] }
}

/* ----- what is print and not map ----- */

/** Degree labels stand along the left and the top, date and copyright along the bottom. */
const EDGE = { left: 28, top: 16, right: 3, bottom: 14 }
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

/** How much of each pixel may be drawn: 0 for the legend and the printed edges, which never count as sea or coast,
    rising to 1 within a dozen pixels of them, so that a layer ends softly there and not like a coast. */
export function readable({ width, height }: Picture, legend: LegendKind): Float32Array {
  const right = LEGENDS[legend].right + MARGIN
  const open = new Float32Array(width * height)
  for (let y = 0, p = 0; y < height; y++) {
    for (let x = 0; x < width; x++, p++) {
      const edge = Math.min(x - EDGE.left, y - EDGE.top, width - EDGE.right - 1 - x, height - EDGE.bottom - 1 - y, Math.max(x - right, y - BOX.bottom - MARGIN) - 1)
      if (edge >= 0) open[p] = Math.min(1, 0.52 + edge * 0.04)
    }
  }
  return open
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
