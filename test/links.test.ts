import { describe, expect, it } from 'vitest'
import type { StationPin } from '~/composables/useMapOverlay'
import { dashes, fanOf, LINE_WIDTH, linkFeatures, pulse, type Link } from '~/lib/map/links'

const pin = (code: string, recorded: boolean): StationPin => ({ code, recorded, lat: 0, lon: 0, title: '', detail: '', reach: '', tone: 'none' })

describe('lines between a station and the quake', () => {
  it('marches the dashes without changing their length', () => {
    const period = 12 / LINE_WIDTH
    for (let px = 0; px < 30; px++) {
      const [on1, off1, on2, off2] = dashes(px) as [number, number, number, number]
      expect(on1 + off1 + on2 + off2).toBeCloseTo(period)
      expect(on1 + on2).toBeCloseTo(period / 2)
      expect(Math.min(on1, off1, on2, off2)).toBeGreaterThanOrEqual(0)
    }
    expect(dashes(12)).toEqual(dashes(0))
    expect(dashes(3)[1]).toBeCloseTo(3 / LINE_WIDTH) // the gap in front grows: the dashes move along the line
  })

  it('pulses outward and fades', () => {
    expect(pulse(0)).toEqual({ radius: 5, opacity: 0.6 })
    expect(pulse(800)).toEqual({ radius: 13, opacity: 0.3 })
    expect(pulse(1600)).toEqual(pulse(0))
  })

  it('draws from one end and marks the other when it arrives', () => {
    const link: Link = { from: { lat: 0, lon: 100 }, to: { lat: -10, lon: 120 }, recorded: true, label: '160 km, +25 s' }
    expect(linkFeatures([link], 0.5)).toEqual([expect.objectContaining({
      properties: { recorded: true, label: '' }, geometry: { type: 'LineString', coordinates: [[100, 0], [110, -5]] },
    })])
    const [line, end] = linkFeatures([link], 1)
    expect(line!.properties!.label).toBe('160 km, +25 s')
    expect(end!.geometry).toEqual({ type: 'Point', coordinates: [120, -10] })
  })

  it('fans out to recording stations first, and not to all of them', () => {
    const pins = Array.from({ length: 40 }, (_, i) => pin(`S${i}`, i >= 30))
    const fan = fanOf(pins)
    expect(fan).toHaveLength(20)
    expect(fan.slice(0, 11).map(p => p.recorded)).toEqual([...Array(10).fill(true), false])
  })
})
