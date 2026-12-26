/* How long a tsunami takes to every place at sea. It runs at sqrt(g x depth), so the first arrival spreads like
   light through glass of changing thickness: solved once with the fast marching method (Sethian, 1996). */

import { unwrapped, type LatLon } from '~/lib/geo'

/** NOAA's ETOPO1 as a picture of speeds, one cell every `step` degrees. `west` and `north`: the middle of the first cell. */
export interface Sea { url: string, west: number, north: number, east: number, south: number, step: number }
const SEAS: Sea[] = [
  // around Indonesia, every 5 arc-minutes
  { url: '/data/sea-speed-1.webp', west: 90, north: 18, east: 150, south: -20, step: 1 / 12 },
  // from Africa to the Americas, every 15: for a quake far away, as off Kamchatka in July 2025
  { url: '/data/sea-speed-far-1.webp', west: 20 + 1 / 12, north: 66 - 1 / 12, east: 299.75 + 1 / 12, south: -65.75 - 1 / 12, step: 1 / 4 },
]
/** The finest grid with the place well inside, or null. */
export function seaAt(place: LatLon): Sea | null {
  const { lat, lon } = unwrapped<LatLon>({ lat: place.lat, lon: place.lon })
  return SEAS.find(s => lat < s.north - 1 && lat > s.south + 1 && lon > s.west + 1 && lon < s.east - 1) ?? null
}

/** The coarse grid, which knows the coasts of both oceans. */
export const COASTS = SEAS[1]!
/** For a grid: whether a place is land, or null beyond it. */
export const landOf = ({ width, height, west, north, step, speed }: SpeedGrid) => ({ lat, lon }: LatLon): boolean | null => {
  const [col, row] = [Math.round((((lon - west) % 360 + 360) % 360) / step), Math.round((north - lat) / step)]
  return col >= width || row < 0 || row >= height ? null : speed[row * width + col] === 0
}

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

/** A place on the line of a half hour, for its name: `turn` is how the line runs there, in degrees clockwise. */
export interface Mark extends LatLon { minutes: number, turn: number }

/** What the map draws from: minutes times cover, and cover, for every cell; and where the lines get their names. */
export interface Front { width: number, height: number, west: number, north: number, step: number, data: Float32Array, marks: Mark[] }

/** Degrees from the edge of the grid over which the front fades, as nothing is known beyond. */
const FADE = 2.5

export function frontOf(times: Float32Array, grid: SpeedGrid, from: LatLon): Front {
  const { width, height, west, north, step } = grid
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
    const cover = Math.min(1, (Math.min(col, row, width - 1 - col, height - 1 - row) * step) / FADE)
    data[cell * 2] = (time / 60) * cover
    data[cell * 2 + 1] = cover
  }
  return { width, height, west, north, step, data, marks: marksOf(times, data, grid, from) }
}

/** The lines on the map stand this many minutes apart, like BMKG's. */
export const LINE_EVERY = 30
/** And end after so many: BMKG's do about there, and what arrives later is hardly a tsunami any more. */
export const LAST_LINE = 720
/** Directions from the epicentre in which a line may get its name; the map leaves out those without room. */
const RAYS = 32
/** Cells of open sea a name needs on every side. */
const ROOM = 3

/** Where straight ways out from the epicentre cross the lines of the whole hours, and that of the first half hour. */
function marksOf(times: Float32Array, data: Float32Array, { width, height, west, north, step }: SpeedGrid, from: LatLon): Mark[] {
  const marks: Mark[] = []
  const open = (col: number, row: number) => {
    if (col < ROOM || row < ROOM || col >= width - ROOM || row >= height - ROOM) return false
    for (let r = row - ROOM; r <= row + ROOM; r++) for (let c = col - ROOM; c <= col + ROOM; c++) if (times[r * width + c]! === Infinity) return false
    return true
  }
  /** How much a cell adds to the smooth surface that the map draws (`smoothly` in seaLayer.ts), by how many cells away it is. */
  const share = (away: number) => (away < 1 ? 2 / 3 - away ** 2 + away ** 3 / 2 : (2 - away) ** 3 / 6)
  /** Minutes on that surface at a place, in cells. Its lines run a little beside the times of the cells themselves. */
  function drawn(x: number, y: number) {
    let [minutes, cover] = [0, 0]
    for (let r = Math.floor(y) - 1; r < y + 2; r++) for (let c = Math.floor(x) - 1; c < x + 2; c++) {
      const [cell, part] = [(r * width + c) * 2, share(Math.abs(x - c)) * share(Math.abs(y - r))]
      minutes += part * (data[cell] ?? 0)
      cover += part * (data[cell + 1] ?? 0)
    }
    return minutes / Math.max(cover, 1e-3)
  }
  for (let ray = 0; ray < RAYS; ray++) {
    const angle = (ray / RAYS) * 2 * Math.PI
    let [lat, lon, before] = [from.lat, from.lon, Infinity]
    for (;;) {
      lat += Math.cos(angle) * step
      lon += (Math.sin(angle) * step) / Math.cos((lat * Math.PI) / 180)
      const [col, row] = [Math.round((lon - west) / step), Math.round((north - lat) / step)]
      if (col < 0 || row < 0 || col >= width || row >= height) break
      const now = times[row * width + col]! / 60
      const line = Math.floor(now / LINE_EVERY)
      // one line further than a cell ago, and not from one side of an island to the other
      const crossed = Number.isFinite(before) && now - before < LINE_EVERY / 2 && line === Math.floor(before / LINE_EVERY) + 1
      before = now
      if (!crossed || (line % 2 && line > 1) || line * LINE_EVERY > LAST_LINE || !open(col, row)) continue
      // the cells only tell that a line is near: onto it as it is drawn, up or down the slope, a cell at a time at most
      let [x, y, across, down] = [(lon - west) / step, (north - lat) / step, 0, 0]
      for (let i = 0; i < 4; i++) {
        [across, down] = [drawn(x + 0.5, y) - drawn(x - 0.5, y), drawn(x, y + 0.5) - drawn(x, y - 0.5)]
        const steep = Math.max(1e-3, Math.hypot(across, down))
        const far = Math.max(-1, Math.min(1, (line * LINE_EVERY - drawn(x, y)) / steep)) / steep
        x += far * across
        y += far * down
      }
      const place = { lat: north - y * step, lon: west + x * step }
      const turn = (Math.atan2(across / Math.cos((place.lat * Math.PI) / 180), -down) * 180) / Math.PI
      marks.push({ ...place, minutes: line * LINE_EVERY, turn: turn > 90 ? turn - 180 : turn <= -90 ? turn + 180 : turn })
    }
  }
  return marks
}
