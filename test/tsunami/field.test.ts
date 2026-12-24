import { describe, expect, it } from 'vitest'
import { BYTES, coastField, heightField, LIMITS, readField, type Field } from '~/lib/tsunami/field'
import { locateByCoast } from '~/lib/tsunami/coast'
import { legendThere, locate, starPixels, type Picture } from '~/lib/tsunami/picture'
import { continues, lineStrength, type PlacedField } from '~/lib/tsunami/placed'
import { COASTS, landOf } from '~/lib/tsunami/travel'
import { HEIGHT, readCoasts, readPictures, WIDTH } from './pictures'

const sets = readPictures()
const valueAt = (field: Field, p: number) => readField(field, p).value
const coverAt = (field: Field, p: number) => readField(field, p).cover
const fadeAt = ({ data }: Field, x: number, y: number) => data[(y * WIDTH + x) * BYTES + 2]! / 255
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
        for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (coverAt(field, y * WIDTH + x) && isPrint(x, y, right)) wrong.push(`${x},${y}`)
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
      expect([...star].every(p => coverAt(field, p)), set.id).toBe(true)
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

describe('the coasts in a picture', () => {
  /** The site's own depths, unpacked: a byte of WebP cannot be read here. */
  const land = landOf({ ...COASTS, width: 1120, height: 528, speed: readCoasts() })
  it('place it where the star does, and also when the star lies outside', () => {
    for (const set of sets) {
      const [byStar, byCoast] = [locate(set.arrival, set.epicentre), locateByCoast(set.arrival, land)]
      if (set.id === '20250730110705') { // the quake, at 52.5 N, is just above it; the grid's 35 N, 0 and 35 S are printed on it
        expect(byStar).toBeNull()
        expect([byCoast!.perDegree, byCoast!.corners[0][0], byCoast!.corners[0][1], byCoast!.corners[2][1]].map(v => Math.round(v))).toEqual([2, 66, 51, -40])
        continue
      }
      if (byStar!.perDegree > 15.5 || set.id === '20250730140355') { // too little coast in a close-up: no guess
        expect(byCoast, set.id).toBeNull()
        continue
      }
      for (const corner of [0, 2] as const) for (const axis of [0, 1] as const) {
        expect(Math.abs(byStar!.corners[corner][axis] - byCoast!.corners[corner][axis]) * byStar!.perDegree, set.id).toBeLessThan(2.5) // pixels
      }
    }
  }, 30e3)
  it('do not place one whose coasts are not ours', () => {
    const flat = copy(sets[3]!.arrival)
    for (let i = 0; i < flat.data.length; i += 4) if (flat.data[i + 2]! - flat.data[i]! < 22 && flat.data[i]! < 225) flat.data.set([30, 105, 125], i)
    expect(locateByCoast(flat, land)).toBeNull()
  })
})

describe('a map that is cut off at its edge', () => {
  const placed = (id: string): PlacedField => {
    const set = sets.find(s => s.id === id)!
    return { field: heightField(set.height, set.arrival)!, frame: locate(set.arrival, set.epicentre)! }
  }
  it('is known by the sea that runs into the edge, or under the legend', () => {
    const cut = sets.filter(set => heightField(set.height, set.arrival)!.cut).map(set => set.id)
    expect(cut).toEqual(['20250730110705', '20250730140355', '20250730160350', '20251010085144', '20251010132510', '20260608065124', '20260815050954'])
  })
  it('fades there instead of ending, whatever it shows', () => {
    for (const set of sets) {
      const field = heightField(set.height, set.arrival)!
      expect([fadeAt(field, 27, 120), fadeAt(field, 200, 15), fadeAt(field, 317, 120), fadeAt(field, 200, 226), fadeAt(field, 100, 40)], set.id).toEqual([0, 0, 0, 0, 0])
      expect(fadeAt(field, 200, 130), set.id).toBe(1)
    }
  })
  it('fades slowly only where the sea runs on', () => {
    const [close, whole] = ['20251010132510', '20260815050037'].map(id => heightField(sets.find(s => s.id === id)!.height, sets.find(s => s.id === id)!.arrival)!)
    const right = (field: Field) => [300, 280, 260].map(x => Math.round(fadeAt(field, x, 130) * 10) / 10)
    expect(right(whole!)).toEqual([1, 1, 1])
    expect(right(close!)).toEqual([0.1, 0.4, 0.7])
    // and nowhere a step that an eye would take for a shore
    for (let y = 60; y < HEIGHT; y++) for (let x = 1; x < WIDTH; x++) {
      expect(Math.max(Math.abs(fadeAt(close!, x, y) - fadeAt(close!, x - 1, y)), Math.abs(fadeAt(close!, x, y) - fadeAt(close!, x, y - 1)))).toBeLessThan(0.05)
    }
  })
  it('goes on in a wider map of the same sea, and only in that', () => {
    const pairs = [['20251010085144', '20251010132510'], ['20250730160350', '20250730140355'], ['20260608064042', '20260608065124']] as const
    for (const [wide, close] of pairs) {
      expect(continues(placed(wide), placed(close)), close).toBe(true)
      expect(continues(placed(close), placed(wide)), wide).toBe(false)
    }
    expect(continues(placed('20260815050037'), placed('20260815050954'))).toBe(false) // no wider
    expect(continues(placed('20260402055618'), placed('20260608065124'))).toBe(false) // wider, but another tsunami
  })
  it('has our lines of arrival only where BMKG colours the sea, fainter the later', () => {
    const [close, wide] = [placed('20251010132510'), placed('20251010085144')]
    const [near, east, java] = [{ lat: 7, lon: 128 }, { lat: 8, lon: 134 }, { lat: -5, lon: 110 }]
    expect(lineStrength(close, near, 30)).toBeGreaterThan(0.8)
    expect(lineStrength(close, east, 60)).toBe(0) // beyond the picture
    expect(lineStrength({ ...close, around: wide }, east, 60)).toBeGreaterThan(0.8) // and in the wider one around it
    expect(lineStrength({ ...close, around: wide }, java, 60)).toBe(0) // calm sea
    expect(lineStrength(wide, east, 540) / lineStrength(wide, east, 60)).toBeCloseTo(0.35)
    expect([60, 180, 300].map(minutes => lineStrength(null, near, minutes)).map(v => v.toFixed(1))).toEqual(['1.0', '0.6', '0.0']) // without a map of BMKG's
  })
  it('does not go on in a map that tells something else', () => {
    const [wide, close] = [placed('20251010085144'), placed('20251010132510')]
    const other = { ...wide, field: { ...wide.field, data: wide.field.data.map((v, i) => (i % BYTES ? v : Math.min(255, v + 40))) } }
    expect(continues(other, close)).toBe(false)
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
    expect(coverAt(field, 111 * WIDTH + 120)).toBe(1)
    expect(coverAt(field, 110 * WIDTH + 160)).toBe(0)
  })
})
