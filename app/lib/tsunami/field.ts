/* The layers in BMKG's pictures, each as a smooth field that the map draws outlines from. The pictures of
   a message show the same ground, so what differs between two of them is a layer. */

import { fadeOf, legendThere, readable, starPixels, type Picture } from './picture'

/** Three bytes a pixel: the value (STEPS to one of BMKG's classes) times the cover, how surely the layer covers it, and
    how strongly it may be drawn, which falls towards the ends of the map. */
export interface Field {
  width: number
  height: number
  data: Uint8Array
  /** The sea goes on beyond the picture: what is drawn fades there for want of map, not of water. */
  cut: boolean
}
export const BYTES = 3
export const STEPS = 80
/** The value and the cover, 0 to 1, of a pixel. */
export function readField({ data }: Field, p: number): { value: number, cover: number } {
  const [value, cover] = [data[p * BYTES]!, data[p * BYTES + 1]!]
  return { value: cover ? ((value / cover) * 255) / STEPS : 0, cover: cover / 255 }
}

/* BMKG colours the height on a sliding scale: yellow (green 255), over orange (170) to red (0). Its legend gives
   yellow for 0 to 0.5 m, orange for 0.5 to 3 m and red for over 3 m. The legend's own colours are the limits: 0.5 m
   where the scale reaches the legend's orange, 3 m where it reaches the full red. The pictures bear out the first:
   the count of pixels per step of green jumps exactly between 171 and 170 (49 to 240 off Kamchatka, 13 to 81 in the
   Pacific picture), so the scale changes there. What lies between orange and red is under 3 m, however dark.
   Values: 0 to 1 how solid the palest yellow is drawn, 1 to 2 yellow to orange, 2 to 3 orange to red. */
const [YELLOW, ORANGE] = [255, 170]
const FULL_RED = 8
export const LIMITS = { half: 2, three: 2.95 } as const
const valueOf = (green: number) => green <= FULL_RED ? 3 : green <= ORANGE ? 2 + (0.94 * (ORANGE - green)) / ORANGE : 1 + (YELLOW - Math.min(YELLOW, green)) / (YELLOW - ORANGE)

/** The coasts come in the legend's plain colours, with a darker outline of the same hue: yellow (255, 255, 0),
    orange (255, 170, 0) and red. */
const levelOf = (red: number, green: number) => (green > red * 0.85 ? 1 : green > red * 0.35 ? 2 : 3)

const sameSize = (a: Picture, b: Picture) => a.width === b.width && a.height === b.height

/** One pass of a small blur that leaves unknown pixels out of every mean, and unknown. */
function blur(values: Float32Array, known: Uint8Array, width: number) {
  for (const step of [1, width]) {
    const before = values.slice()
    for (let p = 0; p < values.length; p++) {
      if (!known[p]) continue
      let [sum, weight] = [2 * before[p]!, 2]
      for (const q of [p - step, p + step]) {
        if (!known[q]) continue
        sum += before[q]!
        weight++
      }
      values[p] = sum / weight
    }
  }
}

/** Fills what a thin mark covers, a line, a grid dot or the stroke of a letter: at most GAP pixels, and only between
    real readings on both sides. An island or a wide label is wider. An arm of the star is up to ARM pixels wide. */
const [GAP, ARM] = [3, 4]
function closeThin(values: Float32Array, known: Uint8Array, open: Uint8Array, star: Set<number>, width: number) {
  const before = known.slice()
  for (let p = 0; p < values.length; p++) {
    if (before[p] || !open[p]) continue
    let [sum, n] = [0, 0]
    const most = star.has(p) ? ARM : GAP
    for (const step of [1, width, width + 1, width - 1]) {
      let [a, b] = [1, 1]
      while (a <= most && !before[p - a * step] && open[p - a * step]) a++
      while (b <= most && !before[p + b * step] && open[p + b * step]) b++
      if (a + b - 1 > most || !before[p - a * step] || !before[p + b * step]) continue
      sum += (values[p - a * step]! * b + values[p + b * step]! * a) / (a + b)
      n++
    }
    if (!n) continue
    values[p] = sum / n
    known[p] = 1
  }
}

/** What is left of the star, its middle, takes the highest value that a real part of its edge reaches: the sea is
    probably highest there, but one pixel does not speak for all of it. */
const [EDGE_PIXELS, EDGE_PART] = [3, 0.1]
function closeStar(values: Float32Array, known: Uint8Array, star: Set<number>, width: number) {
  const around = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1]
  const read = (p: number) => known[p] === 1 && !star.has(p)
  // the white outline is as unreadable as the star itself
  const hidden = [...star].flatMap(p => [p, ...around.map(step => p + step)]).filter(p => !read(p))
  const edge = [...new Set(hidden.flatMap(p => around.map(step => p + step)))].filter(read).map(p => values[p]!).sort((a, b) => b - a)
  if (edge.length < EDGE_PIXELS) return
  const highest = edge[Math.max(EDGE_PIXELS, Math.ceil(edge.length * EDGE_PART)) - 1]!
  for (const p of star) {
    if (known[p]) continue
    values[p] = highest
    known[p] = 1
  }
}

/** Runs the sea on under the coast by this many pixels: the map cuts it at its own coast. */
const UNDER = 5
function runUnder(values: Float32Array, known: Uint8Array, open: Uint8Array, width: number) {
  const around = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1]
  for (let round = 0; round < UNDER; round++) {
    const before = known.slice()
    for (let p = 0; p < values.length; p++) {
      if (before[p] || !open[p]) continue
      const near = around.filter(step => before[p + step])
      if (near.length < 2) continue
      values[p] = near.reduce((sum, step) => sum + values[p + step]!, 0) / near.length
      known[p] = 1
    }
  }
}

/** Sets every patch of fewer than `least` pixels above the limit, or below it, to `to`. */
function dropSpecks(values: Float32Array, known: Uint8Array, width: number, side: 'above' | 'below', limit: number, least: number, to: number) {
  const seen = new Uint8Array(values.length)
  const inPatch = (p: number) => known[p] === 1 && values[p]! >= limit === (side === 'above')
  for (let first = 0; first < values.length; first++) {
    if (seen[first] || !inPatch(first)) continue
    seen[first] = 1
    const patch = [first]
    for (const p of patch) {
      for (const q of [p - 1, p + 1, p - width, p + width]) {
        if (seen[q] || !inPatch(q)) continue
        seen[q] = 1
        patch.push(q)
      }
    }
    if (patch.length < least) for (const p of patch) values[p] = to
  }
}

/** From this value on the sea counts as coloured. */
const COLOURED = 0.3

function pack(values: Float32Array, cover: (p: number) => number, { fade, cut }: ReturnType<typeof fadeOf>, { width, height }: Picture): Field {
  const data = new Uint8Array(values.length * BYTES)
  for (let p = 0; p < values.length; p++) {
    data[p * BYTES + 2] = Math.round(fade[p]! * 255)
    const covered = cover(p)
    if (!covered) continue
    data[p * BYTES] = Math.round(values[p]! * covered * STEPS)
    data[p * BYTES + 1] = Math.round(covered * 255)
  }
  return { width, height, data, cut }
}

/** The modelled highest sea level. `base`: the travel-time picture, which has the same lines and labels. */
export function heightField(own: Picture, base: Picture): Field | null {
  if (!sameSize(own, base) || !legendThere(own, 'height')) return null
  const { width, height } = base
  const [a, b] = [own.data, base.data]
  const open = readable(base, 'height')
  const values = new Float32Array(width * height)
  const known = new Uint8Array(width * height)
  const grey = new Uint8Array(width * height)
  const star = new Set(starPixels(base))
  for (let p = 0, i = 0; p < values.length; p++, i += 4) {
    if (!open[p] || star.has(p)) continue
    const [r0, g0, b0] = [b[i]!, b[i + 1]!, b[i + 2]!]
    const [r, g, blue] = [a[i]!, a[i + 1]!, a[i + 2]!]
    if (b0 - r0 < 22) grey[p] = 1 // the sea is teal; land, letters, grid and lines are grey
    if (blue < 200 && r > 248) { // solid colour, whatever lies below; it holds no blue, so blue is the share of white on top
      values[p] = valueOf((g - blue) / (1 - blue / 255))
      known[p] = 1
      continue
    }
    // BMKG lays the colour over the sea and the white lines over both. Red then tells how solid the colour is, line
    // or not; blue tells the same only where no line is, and there green tells the colour.
    const solid = (r - r0) / (255 - r0)
    const bare = Math.abs(1 - blue / b0 - solid) < 0.07
    if (grey[p] && (r0 > 190 || solid < 0.03)) continue
    // red rising while blue does not fall is a letter that moved: BMKG sets its labels anew in each picture
    if (!bare && (solid > 0.9 || solid < 0 || blue > b0 - 3)) continue
    known[p] = 1
    if (solid > 0.03) values[p] = solid < 0.5 || !bare ? solid : Math.max(solid, valueOf((g - (1 - solid) * g0) / solid) - (1 - solid))
  }
  closeThin(values, known, open, star, width)
  closeStar(values, known, star, width)
  closeThin(values, known, open, star, width) // the star's outline
  // The model's coarse cells thin out within 2 pixels of a coast. There the sea further out counts, unless it is lower.
  const before = values.slice()
  const land = grey.map((g, p) => (g && !known[p] ? 1 : 0))
  const shore: number[] = []
  for (let p = 2 * width; p < values.length - 2 * width; p++) {
    if (known[p] && [1, 2, width, 2 * width].some(step => land[p - step] || land[p + step])) shore.push(p)
  }
  for (const p of shore) known[p] = 0
  runUnder(values, known, open, width)
  for (const p of shore) {
    values[p] = known[p] ? Math.max(values[p]!, before[p]!) : before[p]!
    known[p] = 1
  }
  dropSpecks(values, known, width, 'above', LIMITS.half, 4, LIMITS.half - 0.05)
  dropSpecks(values, known, width, 'above', 0.1, 12, 0)
  for (const solid of [0.85, 0.6, 0.35, 0.12]) dropSpecks(values, known, width, 'below', solid, 16, solid + 0.05)
  const read = values.slice()
  blur(values, known, width)
  for (let p = 0; p < values.length; p++) if (read[p]! >= LIMITS.three) values[p] = read[p]! // never smooths BMKG's worst class away
  return pack(values, p => known[p]!, fadeOf(base, 'height', p => (known[p] ? values[p]! > COLOURED : null)), base)
}

/** The coasts under warning, as a strip along each. `base`: the travel-time picture. */
export function coastField(warning: Picture, base: Picture, wide: number): Field | null {
  if (!sameSize(warning, base) || !legendThere(warning, 'warning')) return null
  const { width, height } = base
  const a = warning.data
  const open = readable(base, 'warning')
  for (const p of starPixels(base)) open[p] = 0
  const values = new Float32Array(width * height)
  const known = new Uint8Array(width * height)
  for (let p = 0, i = 0; p < values.length; p++, i += 4) {
    if (!open[p] || a[i]! < 180 || a[i]! - a[i + 2]! < 100) continue
    values[p] = levelOf(a[i]!, a[i + 1]!)
    known[p] = 1
  }
  const cover = new Float32Array(width * height)
  for (let p = 0; p < known.length; p++) {
    if (!known[p]) continue
    for (let dy = -wide; dy <= wide; dy++) for (let dx = -wide; dx <= wide; dx++) if (Math.hypot(dx, dy) < wide + 0.5) cover[p + dy * width + dx] = 1
  }
  const all = new Uint8Array(width * height).fill(1)
  blur(cover, all, width)
  // the level runs on beyond the strip, so that its edge does not pass through the lower ones
  for (let round = 0; round < wide + 4; round++) {
    const before = values.slice()
    for (let p = width; p < values.length - width; p++) {
      if (!before[p]) values[p] = before[p - 1] || before[p + 1] || before[p - width] || before[p + width] || 0
    }
  }
  return pack(values, p => cover[p]! * open[p]!, fadeOf(base, 'warning', () => false), base)
}
