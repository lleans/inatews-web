/* How long a tsunami takes to every place at sea. It runs at sqrt(g x depth), so the first arrival spreads like
   light through glass of changing thickness: solved once with the fast marching method (Sethian, 1996). */

import type { LatLon } from '~/lib/geo'

/** NOAA's ETOPO1 for the seas around Indonesia, one cell every 5 arc-minutes, as a picture of speeds. */
export const SEA_SPEED = { url: '/data/sea-speed-1.webp', west: 90, north: 18, east: 150, south: -20, step: 1 / 12 }
export const knowsSea = ({ lat, lon }: LatLon) => lat < SEA_SPEED.north - 1 && lat > SEA_SPEED.south + 1 && lon > SEA_SPEED.west + 1 && lon < SEA_SPEED.east - 1

/** How far from the epicentre the sea is lifted at once, metres: a disc as large as the area that breaks in a quake of
    this magnitude (Strasser and others, 2010, for quakes where plates meet). With it, half of BMKG's half-hour marks
    lie within 7 minutes of ours in four events; from a single point it was 11. */
export const liftedRadius = (mag: number) => 1000 * Math.sqrt(10 ** (-3.476 + 0.952 * mag) / Math.PI)

/** Speeds on an even grid of degrees, rows from north to south. 0 is land. */
export interface SpeedGrid { width: number, height: number, west: number, north: number, step: number, speed: Uint8Array }
/** A byte of the grid in metres a second: sqrt(depth in metres) * 0.7 was stored, for at least 10 m. */
const METRES_A_SECOND = Math.sqrt(9.81) / 0.7
const DEGREE = 111195

/** Seconds from the epicentre to each cell, Infinity on land and where the sea does not lead. */
export function travelTimes({ width, height, west, north, step, speed }: SpeedGrid, from: LatLon, radius = 0): Float32Array {
  const times = new Float32Array(width * height).fill(Infinity)
  const done = new Uint8Array(width * height)
  const dy = step * DEGREE
  const across = Float64Array.from({ length: height }, (_, row) => dy * Math.cos(((north - row * step) * Math.PI) / 180))

  // a heap of cells, the earliest first
  const heap = new Int32Array(width * height)
  const place = new Int32Array(width * height).fill(-1)
  let size = 0
  function up(i: number) {
    const cell = heap[i]!
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (times[heap[parent]!]! <= times[cell]!) break
      place[heap[i] = heap[parent]!] = i
      i = parent
    }
    place[heap[i] = cell] = i
  }
  function take(): number {
    const first = heap[0]!
    const cell = heap[--size]!
    let i = 0
    for (let child = 1; child < size; child = 2 * i + 1) {
      if (child + 1 < size && times[heap[child + 1]!]! < times[heap[child]!]!) child++
      if (times[heap[child]!]! >= times[cell]!) break
      place[heap[i] = heap[child]!] = i
      i = child
    }
    place[heap[i] = cell] = i
    return first
  }
  function set(cell: number, time: number) {
    if (time >= times[cell]!) return
    times[cell] = time
    if (place[cell]! < 0) heap[place[cell] = size++] = cell
    up(place[cell]!)
  }

  // the sea within `radius` metres starts at once, and the cells just outside it straight from its edge;
  // where that is all land, the nearest sea starts
  const [x, y] = [(from.lon - west) / step, (north - from.lat) / step]
  for (let reach = radius / dy + 1.5; !size && reach < radius / dy + 12; reach++) {
    for (let row = Math.max(0, Math.ceil(y - reach)); row <= Math.min(height - 1, y + reach); row++) {
      for (let col = Math.max(0, Math.ceil(x - reach)); col <= Math.min(width - 1, x + reach); col++) {
        const v = speed[row * width + col]!
        const away = Math.hypot((col - x) * across[row]!, (row - y) * dy)
        if (v && away < reach * dy) set(row * width + col, Math.max(0, away - radius) / (v * METRES_A_SECOND))
      }
    }
  }

  while (size) {
    const cell = take()
    done[cell] = 1
    const row = (cell / width) | 0
    const col = cell - row * width
    for (let side = 0; side < 4; side++) {
      const [c, r] = [col + (side === 0 ? -1 : side === 1 ? 1 : 0), row + (side === 2 ? -1 : side === 3 ? 1 : 0)]
      if (c < 0 || r < 0 || c >= width || r >= height) continue
      const next = r * width + c
      const v = speed[next]!
      if (!v || done[next]) continue
      const a = Math.min(c && done[next - 1] ? times[next - 1]! : Infinity, c < width - 1 && done[next + 1] ? times[next + 1]! : Infinity)
      const b = Math.min(r && done[next - width] ? times[next - width]! : Infinity, r < height - 1 && done[next + width] ? times[next + width]! : Infinity)
      const slow = 1 / (v * METRES_A_SECOND)
      const [p, q] = [1 / across[r]! ** 2, 1 / dy ** 2]
      // a front crossing the cell at a slant, else one that comes straight along a row or a column
      let time = Math.min(a + across[r]! * slow, b + dy * slow)
      if (a < Infinity && b < Infinity) {
        const mean = (a * p + b * q) / (p + q)
        const root = mean * mean - (a * a * p + b * b * q - slow * slow) / (p + q)
        const slant = mean + Math.sqrt(Math.max(0, root))
        if (root >= 0 && slant >= Math.max(a, b)) time = Math.min(time, slant)
      }
      set(next, time)
    }
  }
  return times
}

/** What the map draws from: minutes times cover, and cover, for every cell. */
export interface Front { width: number, height: number, data: Float32Array }

/** Cells from the edge of the grid over which the front fades, as nothing is known beyond. */
const FADE = 30

export function frontOf(times: Float32Array, { width, height }: SpeedGrid): Front {
  const data = new Float32Array(width * height * 2)
  for (let cell = 0; cell < times.length; cell++) {
    const [col, row] = [cell % width, (cell / width) | 0]
    let time = times[cell]!
    if (time === Infinity) { // one cell on under the coast: the map cuts it at its own
      let [sum, n] = [0, 0]
      for (let r = Math.max(0, row - 1); r <= Math.min(height - 1, row + 1); r++) {
        for (let c = Math.max(0, col - 1); c <= Math.min(width - 1, col + 1); c++) {
          if (times[r * width + c]! === Infinity) continue
          sum += times[r * width + c]!
          n++
        }
      }
      if (!n) continue
      time = sum / n
    }
    const cover = Math.min(1, Math.min(col, row, width - 1 - col, height - 1 - row) / FADE)
    data[cell * 2] = (time / 60) * cover
    data[cell * 2 + 1] = cover
  }
  return { width, height, data }
}
