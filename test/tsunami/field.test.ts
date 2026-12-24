import { describe, expect, it } from 'vitest'
import { coastField, heightField, LIMITS, STEPS, type Field } from '~/lib/tsunami/field'
import { legendThere, locate, starPixels, type Picture } from '~/lib/tsunami/picture'
import { HEIGHT, readPictures, WIDTH } from './pictures'

const sets = readPictures()
const valueAt = ({ data }: Field, p: number) => (data[p * 2 + 1] ? ((data[p * 2]! / data[p * 2 + 1]!) * 255) / STEPS : 0)
const count = (field: Field, from: number) => Array.from({ length: WIDTH * HEIGHT }, (_, p) => valueAt(field, p)).filter(v => v >= from - 0.02).length
const copy = (picture: Picture): Picture => ({ ...picture, data: picture.data.slice() })

/** Measured by hand on BMKG's pictures, apart from the code: the legend's box, the date and copyright. */
const isPrint = (x: number, y: number, legendRight: number) => (x >= 4 && x <= legendRight && y >= 4 && y <= 41) || y >= 229

describe('BMKG\'s 30 different pictures', () => {
  it('keeps every layer out of the legend and the date line', () => {
    for (const set of sets) {
      const height = heightField(set.height, set.arrival)!
      const coast = coastField(set.warning, set.arrival, 2)!
      for (const [name, field, right] of [['height', height, 155], ['coast', coast, 287]] as const) {
        const wrong: string[] = []
        for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (field.data[(y * WIDTH + x) * 2 + 1] && isPrint(x, y, right)) wrong.push(`${x},${y}`)
        expect(wrong, `${set.id} ${name}`).toEqual([])
      }
    }
  })

  it('closes the star from around it: the middle no lower and nothing higher than what touches it', () => {
    for (const set of sets) {
      const star = new Set(starPixels(set.arrival))
      if (!star.size) continue
      const field = heightField(set.height, set.arrival)!
      // BMKG's own colours next to the star: under 0.5 m, up to 3 m, over 3 m
      const near = [...star].flatMap(p => [-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap(dy => [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(dx => p + dy * WIDTH + dx))).filter(p => !star.has(p))
      const classes = near.map(p => [...set.height.data.subarray(p * 4, p * 4 + 3)] as [number, number, number])
        .filter(([r, , b]) => r > 248 && b < 200).map(([, g, b]) => { const green = (g - b) / (1 - b / 255); return green <= 8 ? 3 : green <= 170 ? 2 : 1 })
      const inside = Math.max(...[...star].map(p => valueAt(field, p)))
      expect(inside, set.id).toBeGreaterThan(0)
      expect(inside >= LIMITS.three ? 3 : inside >= LIMITS.half ? 2 : 1, set.id).toBeLessThanOrEqual(Math.max(1, ...classes))
      expect([...star].every(p => field.data[p * 2 + 1]), set.id).toBe(true)
      if (set.id === '20250730160350') expect(inside).toBeLessThan(LIMITS.three)
    }
  })

  it('finds over 3 m only off Kamchatka, where BMKG drew it', () => {
    const over = sets.map(set => [set.id, count(heightField(set.height, set.arrival)!, LIMITS.three)] as const).filter(([, n]) => n)
    expect(over.map(([id]) => id)).toEqual(['20250730140355', '20250730160350'])
    expect(over[0]![1]).toBeGreaterThan(900)
    expect(over[1]![1]).toBeLessThan(4) // one pixel beside the star, which must not colour the star's whole middle
  })

  it('reads no warned coast as awas, and siaga only where a message had it', () => {
    const levels = sets.map(set => [set.id, count(coastField(set.warning, set.arrival, 1)!, 3), count(coastField(set.warning, set.arrival, 1)!, 2) > 0] as const)
    expect(levels.filter(([, awas]) => awas)).toEqual([])
    expect(levels.filter(([, , siaga]) => siaga).map(([id]) => id)).toEqual(['20250730110705', '20260402055618', '20260608064042', '20260608065124', '20260815050954'])
  })

  it('places a picture by its star and grid, and no picture without its star', () => {
    const scale = sets.map(set => locate(set.arrival, set.epicentre)?.perDegree ?? null)
    const known = [null, 11.55, 1.55, 3.55, 53.2, 8.16, 3.3, 15.15, 12.4, 12.4] // pixels per degree, checked against the coasts of Natural Earth
    for (const [i, expected] of known.entries()) {
      if (expected === null) expect(scale[i], sets[i]!.id).toBeNull()
      else expect(scale[i]! / expected, sets[i]!.id).toBeCloseTo(1, 1.7)
    }
  })
})

describe('a changed picture', () => {
  const set = sets.at(-1)!
  it('is not read when the legend is not where it was', () => {
    expect(legendThere(set.height, 'height')).toBe(true)
    expect(legendThere(set.warning, 'height')).toBe(false)
    const moved = copy(set.height)
    moved.data.set(set.height.data.subarray(0, WIDTH * 4 * 60), WIDTH * 4 * 10) // ten rows lower
    expect(heightField(moved, set.arrival)).toBeNull()
    expect(coastField(set.height, set.arrival, 1)).toBeNull()
  })
  it('never fills what lies between two readings when it is wider than a line', () => {
    const [height, base] = [copy(set.height), copy(set.arrival)]
    // open yellow sea with a grey bar across: 3 pixels wide on the left, 12 on the right
    for (let y = 90; y < 130; y++) {
      for (let x = 100; x < 180; x++) {
        const bar = x < 140 ? y >= 110 && y < 113 : y >= 104 && y < 116
        const i = (y * WIDTH + x) * 4
        base.data.set(bar ? [180, 180, 180] : [30, 105, 125], i)
        height.data.set(bar ? [180, 180, 180] : [255, 255, 0], i)
      }
    }
    const field = heightField(height, base)!
    expect(field.data[(111 * WIDTH + 120) * 2 + 1]).toBe(255)
    expect(field.data[(110 * WIDTH + 160) * 2 + 1]).toBe(0)
  })
})
