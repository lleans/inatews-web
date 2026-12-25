/* Which open stations a quake gets, how far away, and for how long they are drawn. Asks nothing of any service. */
import { describe, expect, it } from 'vitest'
import { createRecorder, type Source } from '~/components/detail/seismograms/recorder'
import { NETWORKS, STATIONS } from '~/lib/seismo/openStations'
import { TABLE_END } from '~/lib/seismo/travelTimes'

const quake = (lat: number, lon: number, mag = 6): Source => ({ id: 'q', time: '2026-12-01T00:00:00.000Z', lat, lon, depth: 10, mag })
const look = (source: Source, count = 4) => createRecorder(source, () => {}, count).snapshot()
const codes = (source: Source) => look(source).shown.map(s => s.station.code)

describe('the nearest open station', () => {
  it.each([
    ['Kamchatka, M8.7 of July 2025', 52.56, 160.04, 'IU.PET', 107],
    ['Kuril Islands', 43.893, 147.637, 'JP.JKA', 404],
    ['Noto, Japan', 37.5, 137.27, 'IU.MAJO', 135],
    ['Taiwan', 21.875, 121.531, 'TW.TWGB', 115],
    ['Chile, south of Concepción', -37.2, -73.3, 'C1.BI05', 51],
    ['Chiapas, Mexico', 16.549, -93.425, 'MX.CCIG', 141],
    ['Tonga', -19.631, -173.417, 'AU.NIUE', 371],
    ['Fiji, from beyond the date line', -17.9, -179.5, 'II.MSVF', 260],
    ['Rat Islands', 51.857, 176.926, 'AV.LSNW', 110],
  ])('%s', (_, lat, lon, code, km) => {
    const [first] = look(quake(lat, lon)).shown
    expect(first!.station.code).toBe(code)
    expect(Math.round(first!.km)).toBe(km)
  })

  it('stays the same in and around Indonesia, unless a nearer one is open, or its sensor is dead as in Kulim', () => {
    expect(codes(quake(-8.41, 121.39))).toEqual(['II.KAPI', 'AU.KNRA', 'AU.MTN', 'MY.SBM']) // Flores
    expect(codes(quake(5.79, 125.14))).toEqual(['IU.DAV', 'PS.KOR', 'II.KAPI', 'MY.SBM']) // Mindanao
    expect(codes(quake(-6.86, 107))).toEqual(['AU.XMI', 'MS.UBIN', 'MY.KSM', 'MY.KOM']) // West Java
    expect(codes(quake(5.3, 95.3))).toEqual(['MY.IPM', 'MY.KOM', 'MS.UBIN', 'IU.CHTO']) // Aceh: was Kulim
    expect(codes(quake(-1.9, 138.8))[0]).toBe('PS.JAY') // Papua: was Koror, five times as far
  })

  it('has at least three others wherever the quake is', () => {
    for (let lat = -90; lat <= 90; lat += 10) {
      for (let lon = -180; lon < 180; lon += 20) expect(codes(quake(lat, lon)), `${lat} ${lon}`).toHaveLength(4)
    }
  })

  it('comes with 16 in all, or fewer where the travel-time table ends before that', () => {
    const japan = look(quake(36.2, 139.8), 99)
    expect(japan.shown).toHaveLength(16)
    expect(japan.hasMore).toBe(false)
    const { shown } = look(quake(-28.6, -137.9), 99) // the middle of the South Pacific
    expect(shown.length).toBeLessThan(16)
    expect(shown.at(-1)!.km).toBeLessThanOrEqual(TABLE_END)
  })
})

describe('how long is drawn', () => {
  const seconds = (source: Source, count: number) => {
    const { origin, to } = look(source, count)
    return (to - origin) / 1000
  }

  it('is long enough for a big quake close by, which shakes on long after its S wave', () => {
    expect(seconds(quake(52.56, 160.04, 8.7), 1)).toBe(720)
    expect(seconds(quake(43.893, 147.637, 7.2), 1)).toBe(420)
    expect(seconds(quake(53.841, 157.826, 6.7), 1)).toBe(180)
  })

  it('reaches past the S wave of the farthest station shown', () => {
    const view = look(quake(52.56, 160.04, 6.7))
    expect(view.to).toBeGreaterThan(Math.max(...view.shown.map(s => s.s)) + 60e3)
  })
})

describe('the list', () => {
  it('has each station once, somewhere on Earth, with a place and who runs it', () => {
    expect(new Set(STATIONS.map(s => s.code)).size).toBe(STATIONS.length)
    for (const { code, net, sta, loc, lat, lon, place } of STATIONS) {
      expect(`${net}.${sta}.${loc}`, code).toMatch(/^[A-Z][A-Z\d]?\.[A-Z\d]{3,5}\.(\d\d|--)$/)
      expect(Math.abs(lat), code).toBeLessThanOrEqual(90)
      expect(Math.abs(lon), code).toBeLessThanOrEqual(180)
      expect(place, code).toMatch(/^\p{L}/u)
      expect(NETWORKS[net], code).toBeDefined()
    }
  })

  it('credits only networks that are in it', () => {
    expect(Object.keys(NETWORKS).filter(net => !STATIONS.some(s => s.net === net))).toEqual([])
    for (const { doi } of Object.values(NETWORKS)) if (doi) expect(doi).toMatch(/^10\.\d{4,}\/\S+$/)
  })
})
