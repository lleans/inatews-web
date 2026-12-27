/* Which of a quake's seismographs are shown, and for how long they are drawn. Asks nothing of any service. */
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createRecorder, type Source } from '~/components/detail/seismograms/recorder'
import type { QuakeDetail, Seismograph, StationHistory, StationList, TsunamiList } from '~/types/api'

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'))
const { quake, seismographs } = read<QuakeDetail>('quake-bmg2026yrvr')
const { stations } = seismographs!
const look = (source: Source, list: Seismograph[], count = 4) => createRecorder(source, list, () => {}, count).snapshot()
const codes = (list: { station: Seismograph }[]) => list.map(s => s.station.code)
/** One that lies so many km north of the quake. */
const north = (km: number, publicData = true): Seismograph => ({ code: `${publicData ? 'XX.' : ''}N${km}`, name: 'North', lat: quake.lat + km / 111.19, lon: quake.lon, publicData })

describe('the seismographs of a quake', () => {
  it('are the nearest with public recordings, and those without that are nearer still', () => {
    const { shown, without, hasMore } = look(quake, stations)
    expect(codes(shown)).toEqual(['II.KAPI', 'S1.AUBRM', 'AU.FITZ', 'AU.KNRA'])
    expect(codes(without)).toEqual(['UMSSI', 'SBNI', 'BASI'])
    expect([shown[0]!, without[0]!].map(s => Math.round(s.km))).toEqual([560, 79])
    expect(hasMore).toBe(true)
  })

  it('without a recording are three at most, the nearest, and none beyond the first with one', () => {
    const silent = [10, 20, 30, 40].map(km => north(km, false))
    expect(codes(look(quake, [north(50), ...silent]).without)).toEqual(['N10', 'N20', 'N30'])
    expect(codes(look(quake, [north(25), ...silent]).without)).toEqual(['N10', 'N20'])
    expect(codes(look(quake, [north(5), ...silent]).without)).toEqual([])
  })

  it('are all on offer, but for one too far away to say when the waves got there', () => {
    const all = look(quake, stations, 99)
    expect([all.shown.length, all.hasMore]).toEqual([16, false])
    expect(codes(look(quake, [north(5500), north(5600)]).shown)).toEqual(['XX.N5500'])
  })

  it('come from the API, which keeps its lists up to date: the code holds none', () => {
    const quakes = readdirSync(new URL('./fixtures', import.meta.url)).filter(f => f.startsWith('quake-')).map(f => read<QuakeDetail>(f.replace('.json', '')))
    const listed = [...read<StationList>('stations').stations, ...quakes.flatMap(q => q.seismographs!.stations), ...read<TsunamiList>('tsunamis').events.flatMap(e => e.openGauges!)]
    const known = new Set([...Object.keys(read<StationHistory>('station-history').stations), ...listed.flatMap(s => [s.code, s.code.split('.').at(-1)!])])
    const files = import.meta.glob<string>('../app/**/*.{ts,vue}', { query: '?raw', import: 'default', eager: true })
    const named = Object.values(files).flatMap(text => [...text.matchAll(/'([\w.]+)'/g)].map(m => m[1]!).filter(code => known.has(code)))
    expect(new Set(named)).toEqual(new Set(['AU.MTN', 'AU.KNRA', 'AU.XMI', 'II.KAPI'])) // how much faster the waves get to these, measured (travelTimes.ts)
  })
})

describe('how long is drawn', () => {
  const seconds = (mag: number, km: number) => {
    const { origin, to } = look({ ...quake, depth: 10, mag }, [north(km)])
    return (to - origin) / 1000
  }

  it('is long enough for a big quake close by, which shakes on long after its S wave', () => {
    expect(seconds(8.7, 107)).toBe(720)
    expect(seconds(7.2, 404)).toBe(420)
    expect(seconds(6.7, 107)).toBe(180)
  })

  it('reaches past the S wave of the farthest station shown', () => {
    const view = look(quake, stations)
    expect(view.to).toBeGreaterThan(Math.max(...view.shown.map(s => s.s)) + 60e3)
  })
})
