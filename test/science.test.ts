/* The ported modules must answer exactly what the prototype's answered (test/golden/golden.json). */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Arrivals, QuakeDetail, StationList } from '~/types/api'
import { stationRows } from '~/lib/arrivals'
import { fromPlane, movementKind, planeTrace, shading } from '~/lib/fault'
import { formatMinutes, moved, placeOf, revisionPoints, revisionSteps } from '~/lib/revisions'
import { decodeMseed } from '~/lib/seismo/miniseed'
import { bandpass, chooseBand, judge, prepare } from '~/lib/seismo/signal'
import { arrivalTimes, travelTimes } from '~/lib/seismo/travelTimes'
import { mmiLabel, mmiMeaning, mmiTone, mmiWord } from '~/lib/shaking'
import { wavefront } from '~/lib/wavefront'

const read = (path: string) => readFileSync(new URL(path, import.meta.url))
const golden = JSON.parse(read('golden/golden.json').toString())
const fixture = <T>(name: string): T => JSON.parse(read(`fixtures/${name}.json`).toString())
const thin = (segments: { start: number, samples: ArrayLike<number> }[]) => segments.map(({ start, samples }) => {
  const all = Array.from(samples)
  return { start, count: all.length, samples: all.filter((_, i) => i % 25 === 0), sum: all.reduce((a, b) => a + b, 0) }
})

describe('travel times', () => {
  it.each(golden.travel)('$km km away, $depth km deep', ({ km, depth, p, s, mtn }) => {
    expect(travelTimes(km, depth)).toEqual({ p, s })
    expect(arrivalTimes('AU.MTN', km, depth)).toEqual(mtn)
  })

  it('gives wavefront radii that invert the table', () => {
    const at = wavefront(33)
    expect(at(0)).toEqual({ p: 0, s: 0 })
    const { p, s } = at(100)
    expect(travelTimes(p, 33).p).toBeCloseTo(100, 0)
    expect(travelTimes(s, 33).s).toBeCloseTo(100, 0)
    expect(p).toBeGreaterThan(s)
  })
})

describe('waveforms', () => {
  const channels = decodeMseed(read('golden/kapi.mseed'))
  const { rate, segments } = channels[0]!

  it('decodes miniSEED sample for sample', () => {
    expect(channels.map(c => ({ ...c, segments: thin(c.segments) }))).toEqual(golden.waves.channels)
  })
  it('refuses a truncated file', () => {
    expect(() => decodeMseed(read('golden/kapi.mseed').subarray(0, 700))).toThrow('Truncated')
  })
  it('filters and judges the same', () => {
    golden.waves.bands.forEach((band: { lo: number, hi: number } | null, i: number) => {
      const traces = prepare(segments, rate, band)
      expect(thin(traces)).toEqual(golden.waves.prepared[i])
      expect(judge(traces, rate, golden.waves.window)).toEqual(golden.waves.verdicts[i])
    })
  })
  it('picks the same band', () => {
    for (const { mag, km, band } of golden.waves.chosen) expect(chooseBand(mag, km)).toEqual(band)
  })
  it('removes what lies outside the band', () => {
    const slow = Float64Array.from({ length: 4000 }, (_, i) => Math.sin((2 * Math.PI * 0.05 * i) / 40))
    expect(Math.max(...bandpass(slow, 40, { lo: 1, hi: 8 }).slice(2000).map(Math.abs))).toBeLessThan(0.001)
  })
})

describe('fault', () => {
  it.each(golden.fault)('$kind', ({ planes, kind, tensor, shading: shade, trace }) => {
    expect(movementKind(planes)).toBe(kind)
    // through JSON, because the golden file cannot hold -0
    const plain = (v: unknown) => JSON.parse(JSON.stringify(v))
    expect(plain(fromPlane(planes[0]))).toEqual(tensor)
    expect(plain(shading(fromPlane(planes[0]), 24))).toEqual(shade)
    expect(plain(planeTrace(planes[1], 12))).toEqual(trace)
  })
})

describe('revisions', () => {
  it.each(Object.keys(golden.updates))('%s', (id) => {
    const { quake, revisions } = fixture<QuakeDetail>(`quake-${id}`)
    const points = revisionPoints(revisions, quake.time)
    const steps = revisionSteps(points).map(s => ('quiet' in s ? { quiet: s.quiet.map(p => p.t) } : { t: s.point.t, changes: s.changes }))
    const { times, moved: move } = golden.updates[id]
    // The prototype wrote 5.35 as "5.3" while counting it as 5.4, and so said "Magnitude 5.3 → 5.3". Here both are 5.4.
    const fixed: Record<string, string> = { 'Magnitude 5.3 → 5.3': 'Magnitude 5.3 → 5.4', 'Magnitude 5.3 → 5.0, now measured as Mw(mB)': 'Magnitude 5.4 → 5.0, now measured as Mw(mB)' }
    // the same steps, in the words of today
    const reworded = (text: string) => text.replace('now measured', 'measured').replace('Now also', 'Also').replace('An analyst checked it', 'Checked by an analyst')
    const expected = golden.updates[id].steps.map((s: { changes?: string[] }) => (s.changes ? { ...s, changes: s.changes.map(c => reworded(fixed[c] ?? c)) } : s))
    expect(points.map(p => p.t)).toEqual(times)
    expect(steps).toEqual(expected)
    expect(moved(placeOf(points[0]!)!, placeOf(points.at(-1)!)!)).toEqual({ km: move.km, direction: move.dir })
  })
  it('handles a quake with no log', () => {
    expect(revisionSteps(revisionPoints([], '2026-12-18T07:06:48Z'))).toEqual([])
    expect(formatMinutes(90)).toBe('1 h 30 min')
  })
})

describe('station arrivals', () => {
  it.each(Object.keys(golden.arrivals))('%s', (id) => {
    const { quake, shaking } = fixture<QuakeDetail>(`quake-${id}`)
    const rows = stationRows(quake, fixture<StationList>('stations').stations, fixture<Arrivals>(`arrivals-${id}`).picks, shaking)
    expect(rows.slice(0, 60).map(({ lat: _lat, lon: _lon, ...row }) => row)).toEqual(golden.arrivals[id])
  })
})

it('names intensities the same; red starts at VII instead of VI', () => {
  for (const { n, label, word, meaning, tone } of golden.mmi) {
    expect([mmiLabel(n), mmiWord(n), mmiMeaning(n), mmiTone(n)]).toEqual([label, word, meaning, n === 6 ? 'warm' : tone])
  }
})
