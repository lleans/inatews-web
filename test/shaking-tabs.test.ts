import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { QuakeDetail, Station } from '~/types/api'
import { stationRows } from '~/lib/arrivals'
import { chartDomain, chartPoints, galTicks, logPlace, nextSort, shakingPins, sortReadings } from '~/lib/shakingChart'
import { after, arrivalNote, firstRecorded, firstStation, keepIfSame, shortName, stationGroups, stationPins } from '~/lib/stationList'

const quakeFile = (id: string): QuakeDetail => JSON.parse(readFileSync(new URL(`./fixtures/quake-${id}.json`, import.meta.url)).toString())
describe('shaking', () => {
  const read = quakeFile('20261208080640')

  it('places every reading inside log scales', () => {
    const points = chartPoints(read.shaking)
    const domain = chartDomain(points)
    expect(points).toHaveLength(read.shaking.length)
    expect(points[0]!.km).toBeLessThan(points.at(-1)!.km)
    for (const p of points) {
      expect(logPlace(p.km, domain.x, 0, 100)).toBeGreaterThan(0)
      expect(logPlace(p.gal, domain.y, 100, 0)).toBeLessThanOrEqual(100)
    }
    expect(galTicks([0.01, 100])).toEqual([0.01, 0.1, 1, 10, 100])
  })

  it('sorts by a column and turns round on the second click', () => {
    const byKm = nextSort({ key: 'peak', ascending: false }, 'km')
    expect(byKm).toEqual({ key: 'km', ascending: true })
    expect(sortReadings(read.shaking, byKm)[0]!.code).toBe('BYLI')
    expect(sortReadings(read.shaking, nextSort(byKm, 'km'))[0]!.code).toBe('BSSI')
  })

  it('pins every station as recorded', () => {
    const pins = shakingPins(read.shaking, read.quake)
    expect(pins.every(p => p.recorded)).toBe(true)
    expect(pins[0]).toMatchObject({ code: 'WLTFM', tone: 'warm', detail: 'MMI IV here · 39 gal', reach: expect.stringMatching(/^31 km, ≈ \+\d+ s$/) })
  })

  it('gives the way to the epicentre, where the line on the map ends', () => {
    // BMKG measures to the broken fault, which begins nearer for a great quake: Kuwus on 15 August 2026
    const kuwus = { ...read.shaking[0]!, lat: -8.565, lon: 120.313, km: 91 }
    expect(shakingPins([kuwus], { lat: -8.4, lon: 121.39, depth: 15 })[0]!.reach).toBe('120 km, ≈ +20 s')
  })
})

describe('stations', () => {
  const { quake } = quakeFile('bmg2026yrvr')
  const origin = Date.parse(quake.time)
  const stations: Station[] = Array.from({ length: 14 }, (_, i) => ({ code: `S${i}`, name: `Station ${i}`, lat: quake.lat + i / 10, lon: quake.lon }))
  const estimated = stationRows(quake, stations, [], [])

  it('lists only the nearest of those without a measurement', () => {
    expect(stationGroups(estimated)).toMatchObject({ measured: [] })
    expect(stationGroups(estimated).expected).toHaveLength(10)
  })

  it('starts from the nearest station, as an estimate', () => {
    expect(firstStation(estimated)).toMatchObject({ code: 'S0', pSeen: false })
    expect(firstStation([])).toBeUndefined()
  })

  const picked = (code: string, ms: number) => stationRows(quake, stations, [{ code, p: new Date(ms).toISOString(), s: null, manual: false }], [])

  it('takes the earliest time over all stations, and the recorded one of a near tie', () => {
    const nearest = estimated[0]!.p
    const late = picked('S3', origin + 27_000)
    expect(firstStation(late)).toMatchObject({ code: 'S0', pSeen: false })
    expect(firstRecorded(late)).toMatchObject({ code: 'S3', p: origin + 27_000 })
    expect(firstStation(picked('S3', nearest + 2900))).toMatchObject({ code: 'S3', pSeen: true })
    expect(firstStation(picked('S3', nearest + 3100))).toMatchObject({ code: 'S0', pSeen: false })
    expect(firstRecorded(estimated)).toBeUndefined()
  })

  it('pins what was recorded apart from our estimates, and names the first', () => {
    const rows = picked('S3', origin + 27_000)
    const [pin] = stationPins(stationGroups(rows).measured, origin)
    expect(pin).toMatchObject({ code: 'S3', recorded: true, tone: 'none', detail: 'First wave recorded 14:07:15 WIB', reach: '33 km, +27 s' })
    expect(stationPins(rows, origin)[0]).toMatchObject({ detail: expect.stringMatching(/^First wave ≈ \d\d:\d\d WIB$/), reach: expect.stringContaining('≈') })
    const first = stationPins(rows, origin, firstStation(rows)).filter(p => p.first)
    expect(first).toEqual([expect.objectContaining({ code: 'S0', first: { label: expect.stringMatching(/^Station 0 · ≈ \d+ s$/), recorded: false } })])
  })

  it('never takes a station whose place is doubtful for the first or a nearest one, also when it has shaken', () => {
    const [near, ...others] = stations as [Station, ...Station[]]
    const doubtful: Station = { ...near, doubtful: true }
    const rows = stationRows(quake, [doubtful, ...others], [], [])
    expect(firstStation(rows)?.code).toBe('S1')
    expect(stationGroups(rows).expected.map(r => r.code)).not.toContain('S0')
    const { shaking: [shaken] } = quakeFile('20261208080640')
    const recorded = stationRows(quake, [doubtful], [{ code: 'S0', p: quake.time, s: null, manual: false }], [{ ...shaken!, code: 'S0' }])
    expect(recorded).toMatchObject([{ ...doubtful, name: shaken!.name, pSeen: true, measured: true }])
    expect(firstRecorded(recorded)).toBeUndefined()
    expect(stationPins(recorded, origin)).toMatchObject([{ code: 'S0', doubtful: true }])
  })

  it('drops the province from a station name', () => {
    const short = (name: string) => shortName({ ...estimated[0]!, name })
    expect(short('Wanasaba, Nusa Tenggara Barat')).toBe('Wanasaba')
    expect(short('Maumere Nusa Tengagara Timur')).toBe('Maumere')
    expect(short('Pematang Sawah Lampung')).toBe('Pematang Sawah')
    expect(short('Bandar Lampung')).toBe('Bandar Lampung')
  })

  it('words the waiting and the gaps', () => {
    expect(after(27_000, 0)).toBe('+27 s')
    expect(after(125_000, 0)).toBe('+2:05 min')
    expect(arrivalNote('found', false)).toBe('')
    expect(arrivalNote('none', true)).toBe('No recorded times yet')
    expect(arrivalNote('none', false)).toBe('No recorded times')
    expect(arrivalNote('skipped', true)).toBe('No recorded times')
    expect(arrivalNote('error', false)).toBe('Recorded times unavailable')
  })

  it('keeps the old pins while nothing changed', () => {
    const old = stationPins(estimated, origin)
    expect(keepIfSame(stationPins(estimated, origin), old)).toBe(old)
  })
})
