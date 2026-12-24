import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { TsunamiGauge, TsunamiList } from '~/types/api'
import { gaugesOf, openingStep, stateTag, stepsOf, stepWords } from '~/lib/tsunami/events'
import { around, arrange, gaugeAt, placeChip, placeName, waterIn, type Box, type Spot } from '~/lib/tsunami/marks'
import { curves } from '~/lib/tsunami/curve'
import { levelAt, runs, withoutLeaps, withoutSpikes, withoutTide, type Reading } from '~/lib/tsunami/seaLevel'
import { districtName, gaugeName } from '~/lib/tsunami/words'

const MINUTE = 60e3
const START = Date.UTC(2026, 5, 7, 16)
/** 18 hours, a reading a minute: a tide, and from the tenth hour a swing of 20 minutes that is 0.7 m high at first. */
const sea: Reading[] = Array.from({ length: 1080 }, (_, i) => {
  const hours = i / 60
  const wave = hours < 10 ? 0 : 0.7 * Math.exp(-(hours - 10) / 3) * Math.sin(((hours - 10) * 2 * Math.PI) / (1 / 3))
  return { at: START + i * MINUTE, level: 2 + 0.6 * Math.cos((hours * 2 * Math.PI) / 12.42) + 0.2 * Math.sin((hours * 2 * Math.PI) / 23.93) + wave }
})

describe('sea level', () => {
  it('takes the tide out and leaves the wave', () => {
    const left = withoutTide(sea)
    expect(Math.max(...left.map(r => r.level))).toBeGreaterThan(0.62)
    expect(Math.max(...left.map(r => r.level))).toBeLessThan(0.76)
    expect(Math.max(...left.slice(0, 590).map(r => Math.abs(r.level)))).toBeLessThan(0.05)
  })
  it('drops a lone false reading and none of the steep wave', () => {
    expect(withoutSpikes(sea)).toHaveLength(sea.length)
    const broken = sea.map((r, i) => (i === 300 ? { ...r, level: 9 } : r))
    expect(withoutSpikes(broken)).toEqual(sea.filter((_, i) => i !== 300))
  })
  it('drops a sensor\'s leap up and back, and keeps a wall of water that comes to stay or grows', () => {
    const leap = sea.map((r, i) => (i >= 300 && i < 305 ? { ...r, level: r.level + 1.4 } : r))
    expect(withoutLeaps(leap)).toEqual(sea.filter((_, i) => i < 300 || i >= 305))
    expect(withoutLeaps(sea)).toEqual(sea)
    const wall = sea.map((r, i) => (i >= 300 ? { ...r, level: r.level + 3 * Math.exp(-(i - 300) / 40) } : r))
    expect(withoutLeaps(wall)).toEqual(wall)
    const great = sea.map(r => ({ ...r, level: r.level * 6 })) // 0.7 m of wave made 4 m, up to 1.3 m a minute
    expect(withoutLeaps(great)).toEqual(great)
  })
  it('knows no level in a silence', () => {
    const silent = sea.filter((_, i) => i < 620 || i > 626)
    expect(runs(silent).map(r => r.length)).toEqual([620, 453])
    expect(levelAt(silent, START + 623 * MINUTE)).toBeNull()
    expect(levelAt(silent, START + 100.5 * MINUTE)).toBeCloseTo((sea[100]!.level + sea[101]!.level) / 2, 6)
  })
})

describe('the line through the readings', () => {
  const quiet = (from: number, minutes: number) => sea.filter((_, i) => i <= from || i >= from + minutes)
  const levels = (all: ReturnType<typeof curves>['solid']) => all.flatMap(c => [c.start, ...c.bends.flatMap(b => [b.a, b.b, b.end])]).map(r => r.level)
  it('makes no peak of its own', () => {
    const { solid, bridges } = curves(runs(sea))
    expect(bridges).toEqual([])
    expect(Math.max(...levels(solid))).toBeLessThanOrEqual(Math.max(...sea.map(r => r.level)))
    expect(Math.min(...levels(solid))).toBeGreaterThanOrEqual(Math.min(...sea.map(r => r.level)))
  })
  it('joins a short silence without a corner and within the readings around it, and leaves a long one open', () => {
    for (let from = 600; from < 700; from++) {
      const readings = quiet(from, 12)
      const { solid, bridges: [bridge] } = curves(runs(readings))
      const { a, b, end } = bridge!.bends[0]!
      const near = readings.filter(r => r.at >= bridge!.start.at - 30 * MINUTE && r.at <= end.at + 30 * MINUTE).map(r => r.level)
      for (const { level } of [a, b]) {
        expect(level).toBeLessThanOrEqual(Math.max(...near) + 1e-9)
        expect(level).toBeGreaterThanOrEqual(Math.min(...near) - 1e-9)
      }
      const before = solid[0]!.bends.at(-1)!
      const steep = (p: Reading, q: Reading) => ((q.level - p.level) / (q.at - p.at)) * MINUTE
      expect(steep(bridge!.start, a)).toBeCloseTo(steep(before.b, before.end), 6)
      expect(steep(b, end)).toBeCloseTo(steep(solid[1]!.start, solid[1]!.bends[0]!.a), 6)
    }
    expect(curves(runs(quiet(620, 17))).bridges).toEqual([])
  })
})

describe('messages', () => {
  const { events } = JSON.parse(readFileSync(new URL('../fixtures/tsunamis.json', import.meta.url), 'utf8')) as TsunamiList
  it('keeps the coasts and gauges known so far, and lifts the coasts at the end', () => {
    const steps = stepsOf(events.find(e => e.id === '20260608064042')!)
    expect(steps.map(s => s.message.wibId)).toEqual(['20260608064042', '20260608064742', '20260608065124', '20260608074001', '20260608083450', '20260608101548'])
    expect(steps.at(-1)).toMatchObject({ closing: true, zones: [] })
    expect(openingStep(steps)).toBe(4)
    expect(stepWords(steps[0]!, true)).toBe('First warning')
    expect(stepWords(steps.at(-1)!, false)).toBe('Warning ended')
    expect(gaugesOf(steps)[0]!.height).toBe(0.75)
  })
  it('adds up the gauges of all messages, as BMKG does not repeat every one', () => {
    const event = events.find(e => e.id === '20251010085144')!
    expect(stepsOf(event).map((s, i) => [stepWords(s, i === 0), ...s.gauges.map(g => g.height)])).toEqual([
      ['First warning'],
      ['Seen at 1 gauge', 0.17],
      ['Seen at 4 gauges', 0.17, 0.11, 0.05, 0.05],
      ['Seen at 7 gauges', 0.17, 0.16, 0.11, 0.1, 0.05, 0.05, 0.05],
      ['Seen at 8 gauges', 0.17, 0.16, 0.13, 0.11, 0.1, 0.05, 0.05, 0.05],
      ['Warning ended', 0.17, 0.16, 0.13, 0.11, 0.1, 0.05, 0.05, 0.05],
    ])
    // while the warning was in force, after the messages of 10:10 and 11:16
    for (const later of [3, 2]) expect(gaugesOf(stepsOf({ ...event, messages: event.messages.slice(later) }))[0]).toMatchObject({ name: 'ESSANG', height: 0.17 })
  })
  it('takes a gauge as the newest message that lists it has it, also when BMKG corrects it down', () => {
    const [event] = events
    const beo: TsunamiGauge = { name: 'BEO', lat: 4.23, lon: 126.78, height: 0.05, at: '2025-10-10T02:12:00.000Z' }
    const wrong: TsunamiGauge = { name: 'ESSANG', lat: 4.46, lon: 126.73, height: 1.7, at: '2025-10-10T02:08:00.000Z' }
    const right: TsunamiGauge = { name: 'ESSANG', lat: 4.42, lon: 126.7, height: 0.17, at: '2025-10-10T02:11:00.000Z' }
    const message = (gauges: TsunamiGauge[]) => ({ ...event!.messages[0]!, stage: 'PD-3.1', gauges })
    const steps = stepsOf({ ...event!, messages: [message([]), message([right]), message([wrong, beo])] })
    expect(steps.map(s => s.gauges)).toEqual([[wrong, beo], [right, beo], [right, beo]])
    // twice in one message, which comes highest first: the higher
    expect(stepsOf({ ...event!, messages: [message([wrong, right])] })[0]!.gauges).toEqual([wrong])
  })
  it('calls an event past only when BMKG closed it', () => {
    const [event] = events
    expect((['active', 'ended', 'unknown'] as const).map(state => stateTag({ ...event!, state }))).toEqual([null, 'Past event', 'Not closed by BMKG'])
  })
  it('writes names readably', () => {
    expect(gaugeName('MELONGUANE-KEPULUANTALAUD')).toBe('Melonguane')
    expect(gaugeName('OFUNATO,JEPANG')).toBe('Ofunato, Japan')
    expect(districtName('MANGGARAI-BARAT BAGIAN UTARA')).toBe('Manggarai Barat, bagian utara')
  })
})

describe('gauges on the map', () => {
  const view = { left: 0, top: 0, right: 400, bottom: 400 }
  const free = { view, taken: [] }
  const spot = (x: number, y: number, high: number, more: Partial<Spot> = {}): Spot => ({ x, y, high, width: 50, chosen: false, reported: true, ...more })
  const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  it('lets the higher gauge choose first, and never lays one chip over another', () => {
    const spots = Array.from({ length: 12 }, (_, i) => spot(200 + (i % 4) * 9, 200 + (i % 3) * 7, i / 10))
    const places = arrange(spots, free)
    expect(places.at(-1)).toMatchObject({ side: 'above', shift: 0 })
    expect(places.filter(Boolean).length).toBeLessThan(12)
    places.forEach((a, i) => places.slice(i + 1).forEach((b) => { if (a && b) expect(overlap(a.box, b.box)).toBe(false) }))
  })
  it('gives the chosen one its place before higher ones, and none to a gauge that has not measured yet', () => {
    expect(arrange([spot(100, 100, 0.8), spot(100, 100, 0.1, { chosen: true })], free)[1]).toMatchObject({ side: 'above', shift: 0 })
    expect(arrange([spot(100, 100, 0.8, { reported: false })], free)).toEqual([null])
  })
  it('keeps off the quake and inside the free part of the map', () => {
    const quake = around({ x: 100, y: 75 })
    expect(overlap(placeChip(spot(100, 100, 1), { view, taken: [quake] })!.box, quake)).toBe(false)
    // August on a phone: the highest gauge, 16 px from the epicentre
    const near = placeChip(spot(116, 104, 0.94, { width: 51 }), { view, taken: [around({ x: 100, y: 100 })] })
    expect(near).toMatchObject({ side: 'right' })
    for (const [x, y] of [[3, 200], [397, 200], [200, 5], [200, 396], [398, 4]] as const) {
      const place = placeChip(spot(x, y, 1, { width: 120 }), free)
      if (place) expect([place.box.left >= 0, place.box.right <= 400, place.box.top >= 0, place.box.bottom <= 400]).toEqual([true, true, true, true])
    }
    expect(placeChip(spot(397, 200, 1, { width: 120 }), free)).not.toBeNull()
    expect(placeChip(spot(450, 200, 1), free)).toBeNull()
  })
  it('puts the name just beyond the chip, on the other side of the gauge at an edge', () => {
    const place = placeChip(spot(100, 100, 1), free)!
    expect(placeName({ y: 100 }, place, 90, free)).toEqual({ left: 55, right: 145, top: place.box.top - 25, bottom: place.box.top - 4 })
    const high = placeChip(spot(20, 40, 1), free)!
    const name = placeName({ y: 40 }, high, 90, free)!
    expect(name.left).toBe(0)
    expect(name.top).toBeGreaterThan(40)
  })
  it('fills a chip to the top at 1 m, and shows a trace of any water', () => {
    expect([0, 0.02, 0.5, 1, 3].map(waterIn)).toEqual([0, 2.5, 10.5, 21, 21])
  })
  it('knows which gauge a pointer means: the chip under it, else the nearest', () => {
    const spots = [spot(100, 100, 0.8), spot(112, 100, 0.1)]
    const places = [placeChip(spots[0]!, free), null]
    expect(gaugeAt({ x: 90, y: 84 }, spots, places, 16)).toBe(0)
    expect(gaugeAt({ x: 109, y: 101 }, spots, places, 16)).toBe(1)
    expect(gaugeAt({ x: 150, y: 150 }, spots, places, 16)).toBeNull()
  })
})
