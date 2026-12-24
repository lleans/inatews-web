import { describe, expect, it } from 'vitest'
import { frontOf, knowsSea, liftedRadius, travelTimes, type SpeedGrid } from '~/lib/tsunami/travel'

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
    const { data } = frontOf(travelTimes(grid, middle), grid)
    expect(data[cell(50, 50) * 2 + 1]).toBe(1)
    expect(data[cell(50, 0) * 2 + 1]).toBe(0)
    expect(knowsSea({ lat: 5.79, lon: 125.14 })).toBe(true)
    expect(knowsSea({ lat: 52.5, lon: 160.3 })).toBe(false)
  })
})
