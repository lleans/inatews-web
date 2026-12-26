import { describe, expect, it } from 'vitest'
import { frontOf, liftedRadius, seaAt, travelTimes, type SpeedGrid } from '~/lib/tsunami/travel'

/** 10 by 10 degrees around the equator, cells of 0.1 degrees, everywhere 4000 m deep. */
const SIZE = 101
const deep = Math.round(Math.sqrt(4000) * 0.7)
const speed = (deep / 0.7) * Math.sqrt(9.81) // metres a second
const open = (): SpeedGrid => ({ width: SIZE, height: SIZE, west: 100, north: 5, step: 0.1, speed: new Uint8Array(SIZE * SIZE).fill(deep) })
const cell = (row: number, col: number) => row * SIZE + col
const middle = { lat: 0, lon: 105 }
const metres = (degrees: number) => degrees * 111195

describe('the first wave', () => {
  it('spreads as a circle over an even sea', () => {
    const times = travelTimes(open(), middle)
    for (const [row, col] of [[50, 90], [10, 50], [80, 90], [20, 10]] as const) {
      const exact = metres(Math.hypot(row - 50, col - 50) * 0.1) / speed
      expect(times[cell(row, col)]! / exact).toBeGreaterThan(0.98)
      expect(times[cell(row, col)]! / exact).toBeLessThan(1.03)
    }
  })
  it('starts at once over the area that was lifted', () => {
    const radius = liftedRadius(7.7)
    expect(radius / 1000).toBeCloseTo(48, 0)
    const times = travelTimes(open(), middle, radius)
    expect(times[cell(50, 53)]).toBe(0)
    expect(times[cell(50, 90)]! / ((metres(4) - radius) / speed)).toBeCloseTo(1, 1)
  })
  it('goes around land, not through it, and never reaches a closed sea', () => {
    const grid = open()
    for (let row = 0; row < 90; row++) grid.speed[cell(row, 70)] = 0 // a wall with its only gap in the south
    for (let i = 0; i <= 10; i++) for (const [r, c] of [[0, i], [10, i], [i, 0], [i, 10]] as const) grid.speed[cell(r, c)] = 0
    const times = travelTimes(grid, middle)
    expect(times[cell(50, 70)]).toBe(Infinity)
    expect(times[cell(5, 5)]).toBe(Infinity)
    expect(times[cell(50, 72)]! / (metres(8) / speed)).toBeGreaterThan(1)
  })
  it('starts at the nearest sea when the epicentre is on land', () => {
    const grid = open()
    for (let row = 46; row <= 54; row++) for (let col = 46; col <= 54; col++) grid.speed[cell(row, col)] = 0
    expect(Number.isFinite(travelTimes(grid, middle)[cell(50, 90)]!)).toBe(true)
  })
  it('fades at the edge of what is known, and is not offered beyond', () => {
    const grid = open()
    const { data } = frontOf(travelTimes(grid, middle), grid, middle)
    expect(data[cell(50, 50) * 2 + 1]).toBe(1)
    expect(data[cell(50, 0) * 2 + 1]).toBe(0)
  })
  it('takes the finest depths there are: close ones for Indonesia, coarse ones for the Pacific and the Indian Ocean', () => {
    const step = (lat: number, lon: number) => { const sea = seaAt({ lat, lon }); return sea && Math.round(sea.step * 60) }
    expect(step(5.79, 125.14)).toBe(5)
    expect([step(52.5, 160.3), step(-36, -73), step(3.3, 95.9), step(38.3, 142.4), step(-15.5, -172.1)]).toEqual([15, 15, 5, 15, 15]) // Kamchatka, Chile, Aceh, Japan, Samoa
    expect(step(36, 15)).toBeNull() // the Mediterranean
  })
  it('names the lines of the hours where there is room, along the line', () => {
    const grid = open()
    const { marks } = frontOf(travelTimes(grid, middle), grid, middle)
    expect(new Set(marks.map(m => m.minutes))).toEqual(new Set([30, 60])) // the corners are 66 minutes away
    for (const { lat, lon, minutes, turn } of marks) {
      expect(Math.hypot(lat, lon - 105) / ((speed * minutes * 60) / 111195)).toBeCloseTo(1, 1)
      // a circle runs across the way out
      const outward = (Math.atan2(-lat, lon - 105) * 180) / Math.PI
      expect(Math.abs(Math.cos(((turn - outward) * Math.PI) / 180))).toBeLessThan(0.1)
      expect(Math.abs(turn)).toBeLessThanOrEqual(90)
    }
    for (let row = 0; row < SIZE; row++) grid.speed[cell(row, 75)] = 0
    const { marks: beside } = frontOf(travelTimes(grid, middle), grid, middle)
    expect(beside.length).toBeGreaterThan(0)
    expect(beside.every(m => Math.abs((m.lon - 100) / 0.1 - 75) >= 3)).toBe(true)
  })
  it('puts each name on its line as the map draws it: smooth, and so a little beside the numbers of the cells', () => {
    const [west, north, step] = [95, 10, 0.2]
    const ridges = Uint8Array.from({ length: SIZE * SIZE }, (_, i) => deep * (0.7 + 0.3 * Math.cos(i / SIZE / 3) * Math.cos((i % SIZE) / 4)))
    const grid: SpeedGrid = { width: SIZE, height: SIZE, west, north, step, speed: ridges }
    const { data, marks } = frontOf(travelTimes(grid, middle), grid, middle)
    // the cubic B-spline of the shader, from its definition
    const share = (away: number) => [1, -4, 6, -4, 1].reduce((sum, k, i) => sum + (k * Math.max(0, away + 2 - i) ** 3) / 6, 0)
    function drawn(x: number, y: number) {
      let [minutes, cover] = [0, 0]
      for (let row = Math.floor(y) - 1; row < y + 2; row++) {
        for (let col = Math.floor(x) - 1; col < x + 2; col++) {
          minutes += share(x - col) * share(y - row) * data[cell(row, col) * 2]!
          cover += share(x - col) * share(y - row) * data[cell(row, col) * 2 + 1]!
        }
      }
      return minutes / cover
    }
    expect(marks.length).toBeGreaterThan(30)
    for (const { lat, lon, minutes, turn } of marks) {
      const [x, y] = [(lon - west) / step, (north - lat) / step]
      const [across, down] = [drawn(x + 0.5, y) - drawn(x - 0.5, y), drawn(x, y + 0.5) - drawn(x, y - 0.5)]
      expect(Math.abs(drawn(x, y) - minutes) / Math.hypot(across, down)).toBeLessThan(0.02) // of a cell: 2 px where the lines go
      expect(Math.abs(Math.sin((turn * Math.PI) / 180 - Math.atan2(across, -down)))).toBeLessThan(0.05) // and along it
    }
  })
})
