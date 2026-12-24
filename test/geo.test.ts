import { describe, expect, it } from 'vitest'
import { inArea } from '~/lib/area'
import { circle, haversine, unwrap } from '~/lib/geo'

it('writes longitudes on one side of the 180 degree line', () => {
  expect([95, 141, 178, -178, -70].map(lon => unwrap(lon))).toEqual([95, 141, 178, 182, 290])
  expect(unwrap(182, -170)).toBe(-178)
})

it('finds a quake in a box drawn across the 180 degree line', () => {
  const box = { kind: 'box', west: 170, east: 190, south: -30, north: -10 } as const
  expect(inArea(box, { lat: -20, lon: -178 })).toBe(true)
  expect(inArea(box, { lat: -20, lon: 160 })).toBe(false)
})

describe('circle', () => {
  it.each([['Kuril Islands', 43.893, 147.637], ['Tonga', -20, 182], ['Savu Sea', -9.5, 121.4]])('keeps every point at the same distance: %s', (_, lat, lon) => {
    const { outline } = circle({ lat, lon }, 1500)
    for (const [x, y] of outline) expect(haversine({ lat, lon }, { lat: y, lon: x })).toBeCloseTo(1500, 3)
    expect(outline.every(([x], i) => !i || Math.abs(x - outline[i - 1]![0]) < 10)).toBe(true) // no jump across the map
  })

  it('closes a circle that holds the pole along the edge of the map', () => {
    const { outline, area } = circle({ lat: 60, lon: 150 }, 4500)
    expect(Math.abs(outline.at(-1)![0] - outline[0]![0])).toBeCloseTo(360)
    expect(area.slice(-3, -1).map(p => p[1])).toEqual([90, 90])
    expect(circle({ lat: 0, lon: 118 }, 500).area).toHaveLength(97)
  })
})
