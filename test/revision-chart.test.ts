import { describe, expect, it } from 'vitest'
import { noteLines, readout } from '~/components/detail/updates/words'
import { chartLayout, fromZero, magAxis, nearest, timeScale, trackOf, wandered } from '~/lib/revisionChart'
import type { RevisionPoint } from '~/lib/revisions'

const point = (t: number, values: Partial<RevisionPoint> = {}): RevisionPoint => ({
  t, ms: t * 60e3, lat: -9.7, lon: 121.4, depth: 80, phases: 20, magType: 'M', mag: 6.4, magCount: 10, manual: false, ...values,
})

describe('scales', () => {
  it('spreads time on a log axis and ends on a tick', () => {
    const { x, ticks } = timeScale([1.5, 25], 40, 340)
    expect(x(1.5 / 1.15)).toBeCloseTo(40)
    expect(x(30)).toBeCloseTo(340)
    expect(ticks.map(t => t.label)).toContain('30 min')
    ticks.slice(1).forEach((t, i) => expect(t.x - ticks[i]!.x).toBeGreaterThanOrEqual(38))
  })

  it('leaves air around magnitudes and starts depth at zero', () => {
    expect(magAxis([5.9, 6.65])).toEqual({ min: 5.8, max: 6.8, ticks: [5.8, 6, 6.2, 6.4, 6.6, 6.8] })
    expect(fromZero([80, 109])).toEqual({ min: 0, max: 150, ticks: [0, 150] })
    expect(fromZero([])).toEqual({ min: 0, max: 1.5, ticks: [0, 1.5] })
  })

  it('takes the later of two marks on the same spot', () => {
    expect(nearest([10, 20, 20, 50], 22)).toBe(2)
    expect(nearest([10, 20], -5)).toBe(0)
  })
})

describe('chart layout', () => {
  const points = [point(1.5, { mag: null, magType: null }), point(2), point(10, { mag: 6.6, magType: 'MLv', manual: true, depth: 109 })]
  const mag = chartLayout(points, 'mag', 5.9, 360)
  const depth = chartLayout(points, 'depth', 5.9, 360)

  it('marks only the values there are, inside the width', () => {
    expect(mag.marks.map(m => m.i)).toEqual([1, 2])
    expect(depth.marks.map(m => m.i)).toEqual([0, 1, 2])
    mag.xs.forEach(x => expect(x).toBeGreaterThan(34))
    mag.xs.forEach(x => expect(x).toBeLessThan(350))
  })
  it('dashes the jump between two ways of measuring', () => {
    expect(mag.dashed).toMatch(/^M[\d.]+ [\d.]+V/)
    expect(depth.dashed).toBe('')
    expect(mag.types.map(t => t.text)).toEqual(['M', 'MLv'])
  })
  it('keeps the time names apart, the one at the edge included', () => {
    const { xTicks } = chartLayout([point(1.5), point(25.5)], 'mag', 5.9, 358)
    expect(xTicks.at(-1)!.label).toBe('30 min')
    xTicks.slice(1).forEach((t, i) => expect(t.labelX - xTicks[i]!.labelX).toBeGreaterThanOrEqual(48))
  })
  it('shows the published magnitude on its own chart only', () => {
    expect(mag.publishedY).toBeGreaterThan(mag.marks[0]!.y)
    expect(depth.publishedY).toBeNull()
  })
  it('puts deeper lower', () => {
    expect(depth.marks[2]!.y).toBeGreaterThan(depth.marks[0]!.y)
  })
})

describe('the track', () => {
  const points = [point(1, { lat: null }), point(2), point(3, { lat: null }), point(4, { lat: -9.9 })]
  const path = trackOf(points)

  it('keeps only positioned revisions and maps the others to the one before', () => {
    expect(path.located.map(l => l.i)).toEqual([1, 3])
    expect([0, 1, 2, 3].map(path.indexOf)).toEqual([0, 0, 0, 1])
    expect(trackOf([point(1, { lat: null })]).indexOf(0)).toBeNull()
  })
  it('measures how far it got', () => {
    expect(wandered(path.located)).toBeCloseTo(22.2, 0)
    expect(wandered([])).toBe(0)
  })
})

it('reads one calculation in words', () => {
  const checked = point(25.5, { mag: 6.29, magType: 'mb', manual: true })
  expect(readout(checked, 'mag')).toBe('M6.3 mb · 25.5 min')
  expect(readout(point(1.5, { mag: null }), 'mag')).toBe('No magnitude · 1.5 min')
  expect(readout(checked, 'depth')).toBe('80 km deep · 25.5 min')
  expect(noteLines(checked)).toEqual(['25.5 min after the quake', 'M6.3 mb · 80 km deep', 'checked by an analyst'])
})
