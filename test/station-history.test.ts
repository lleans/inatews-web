import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { StationHistory } from '~/types/api'
import { EDGE, historyPlot, nearestDot } from '~/lib/historyChart'
import { basis, pastShaking, stationCode, strongestGal, strongestMmi, summary, type PastShaking } from '~/lib/stationHistory'

const history = JSON.parse(readFileSync(new URL('./fixtures/station-history.json', import.meta.url), 'utf8')) as StationHistory
const riung = pastShaking(history, 'RNFM')

it('joins a station with its quakes, newest first', () => {
  expect(riung).toHaveLength(9)
  expect(riung.map(p => p.quake.time)).toEqual(riung.map(p => p.quake.time).sort().reverse())
  expect(pastShaking(history, 'NOWHERE')).toEqual([])
})

it('accepts only a station code from a link', () => {
  for (const code of Object.keys(history.stations)) expect(stationCode(code)).toBe(code)
  for (const text of ['', 'rnfm', 'ABCDEF', 'AB C', 'RNFM\n', '— TSUNAMI WARNING. Leave the coast now.', ['RNFM'], null, undefined]) expect(stationCode(text)).toBeNull()
})

describe('chart', () => {
  it('puts every quake at its date and magnitude, uncut', () => {
    const { dots, magnitudes, dates } = historyPlot(riung, 494)!
    expect(dots).toHaveLength(9)
    expect(magnitudes.map(m => m.value)).toEqual([3, 4, 5, 6, 7, 8]) // M3.9 to M7.7
    expect(dates.length).toBeGreaterThan(1)
    for (const d of dots) {
      expect(d.x - d.r).toBeGreaterThan(EDGE.left - 8)
      expect(d.x + d.r).toBeLessThanOrEqual(494)
    }
    const at = (mag: number) => dots.find(d => d.past.quake.mag === mag)!.y
    expect(at(7.7)).toBeLessThan(at(4.9))
  })
  it('draws stronger shaking larger and with more ink', () => {
    const { dots } = historyPlot(riung, 494)!
    const [weak, strong] = [dots.find(d => d.mmi === 1)!, dots.find(d => d.mmi === 6)!]
    expect(strong.r).toBeGreaterThan(weak.r)
    expect(strong.shade).toBeGreaterThan(weak.shade)
  })
  it('keeps the dots of every station apart, and each within reach', () => {
    for (const code of Object.keys(history.stations)) {
      for (const width of [350, 494]) {
        const dots = historyPlot(pastShaking(history, code), width)?.dots ?? []
        for (const a of dots) {
          expect(nearestDot(dots, a.x, a.y)).toBe(a)
          for (const b of dots) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(11)
        }
      }
    }
  })
  it('leaves out what is not known, and does without for a single quake', () => {
    const [one, two, three] = riung as [PastShaking, PastShaking, PastShaking]
    expect(historyPlot([one, two, { ...three, mmi: null }], 494)!.dots).toHaveLength(2)
    expect(historyPlot([one, { ...two, quake: { ...two.quake, mag: null } }], 494)).toBeNull()
    expect(historyPlot([one], 494)).toBeNull()
  })
})

it('sums up in a few words', () => {
  expect(summary(riung)).toBe('Strongest VI, 9 quakes')
  expect([strongestMmi(riung), strongestGal(riung)]).toEqual([6, 340.8822])
  const [one] = riung
  expect(summary([{ ...one!, mmi: 1 }])).toBe('Strongest I (not felt), 1 quake')
  expect(summary([{ ...one!, mmi: null, pga: null }])).toBe('1 quake')
  expect(basis(history)).toBe('From 42 quakes since 2024')
})
