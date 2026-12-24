import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Focal, QuakeDetail } from '~/types/api'
import { differenceLine, differences, formatMoment, momentFromMw, momentFromTensor, planeWords, solutions, noSolution } from '~/lib/faultText'

const quakeFile = (id: string): QuakeDetail => JSON.parse(readFileSync(new URL(`./fixtures/quake-${id}.json`, import.meta.url)).toString())
const between = (id: string) => {
  const { focal, tensor } = quakeFile(id)
  return differences(focal!, tensor!)
}

describe('differences between BMKG’s two files', () => {
  it('finds none where they tell the same story', () => {
    expect(between('bmg2026yrvr')).toEqual([])
    expect(between('bmg2026yzik')).toEqual([])
  })
  it('finds planes more than 5 degrees apart', () => {
    expect(between('20261208080640')).toEqual(['the fault planes'])
  })
  it('allows rounding, either plane order and the turn past north', () => {
    const one: Focal = { np1: { strike: 359, dip: 40, rake: 179 }, np2: { strike: 90, dip: 80, rake: -90 }, mw: 5.05, depth: 10 }
    const two: Focal = { np1: { strike: 91, dip: 78, rake: -88 }, np2: { strike: 2, dip: 41, rake: -178 }, mw: 5, depth: 12 }
    expect(differences(one, two)).toEqual([])
    expect(differences(one, { ...two, mw: 5.2, depth: 13 })).toEqual(['the magnitude', 'the depth'])
    expect(differences(one, { ...two, mw: null, depth: null })).toEqual([])
  })
})

describe('the one line about the difference', () => {
  const line = (id: string) => {
    const { focal, tensor } = quakeFile(id)
    return differenceLine(focal!, tensor!)
  }
  const one: Focal = { np1: { strike: 100, dip: 30, rake: 90 }, np2: { strike: 280, dip: 60, rake: 90 }, mw: 5.2, depth: 10 }
  it('is empty when the files agree', () => {
    expect(line('bmg2026yrvr')).toBe('')
  })
  it('gives both values, the analysis file first', () => {
    expect(line('20261208080640')).toBe('BMKG’s two files differ: fault direction 109° vs 120°.')
    expect(differenceLine(one, { ...one, mw: 5, depth: 16 })).toBe('BMKG’s two files differ: Mw 5.0 vs 5.2, depth 16 vs 10 km.')
  })
  it('names the movement when that is what changes', () => {
    const sideways: Focal = { ...one, np1: { strike: 100, dip: 90, rake: 0 }, np2: { strike: 190, dip: 90, rake: 180 } }
    expect(differenceLine(sideways, one)).toBe('BMKG’s two files differ: movement thrust vs strike-slip.')
  })
  it('pairs the planes before comparing, whatever their order', () => {
    const swapped: Focal = { ...one, np1: one.np2, np2: { ...one.np1, dip: 40 } }
    expect(differenceLine(swapped, one)).toBe('BMKG’s two files differ: fault tilt 30° vs 40°.')
  })
})

describe('seismic moment', () => {
  it('works it out from the six tensor components', () => {
    const { tensor } = quakeFile('bmg2026yrvr')
    expect(formatMoment(momentFromTensor(tensor!))).toBe('9.3 × 10¹⁷ N·m')
  })
  it('or from Mw when there is only the alert file', () => {
    const [only] = solutions({ ...quakeFile('20260815073130'), tensor: null })
    expect(only!.from).toBe('alert')
    expect(only!.moment).toBe(momentFromMw(7.73))
    expect(formatMoment(only!.moment!)).toBe('5.0 × 10²⁰ N·m')
  })
})

describe('solutions', () => {
  it('puts the analysis file first and copes with neither', () => {
    expect(solutions(quakeFile('bmg2026yrvr')).map(s => [s.from, s.stations])).toEqual([['analysis', 37], ['alert', null]])
    expect(solutions(quakeFile('bmg2026zazw'))).toEqual([])
  })
})

it('describes a plane in words', () => {
  expect(planeWords({ strike: 165.9, dip: 47.8, rake: 161.8 })).toBe('Runs north–south, tilts down toward the west; sideways, right-lateral.')
  expect(planeWords({ strike: 268.4, dip: 85, rake: 90 })).toBe('Runs east–west, is close to vertical; the upper side moved up.')
})

it('says in one short line whether a solution may still come', () => {
  expect(noSolution(2.9, 0)).toBe('No fault solution from BMKG.')
  expect(noSolution(5.2, 3600e3)).toBe('No fault solution from BMKG yet.')
  expect(noSolution(5.2, 10 * 86400e3)).toBe('No fault solution from BMKG.')
})
