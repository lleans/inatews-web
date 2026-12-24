import { describe, expect, it } from 'vitest'
import type { Quake } from '~/types/api'
import { depthBand } from '~/lib/depth'
import { interrupts, replay, REPLAY_MS, stillRing, strongest, viewAt, zoomFor } from '~/lib/replay'
import { WAVE_SECONDS, wavefront } from '~/lib/wavefront'

const quake = (mag: number | null) => ({ mag, depth: 10 }) as Quake

it('sorts depths into three steps', () => {
  expect([null, 0, 69.9, 70, 300, 301].map(depthBand)).toEqual(['shallow', 'shallow', 'shallow', 'medium', 'medium', 'deep'])
})

describe('replay', () => {
  it('spreads from the source and is gone after five seconds for an ordinary quake', () => {
    const rings = replay(quake(3))
    const at = [0, 1000, 2500, 4900].map(ms => rings(ms, 150)!)
    expect(at[0]!.p).toBeLessThan(20)
    expect(at.map(r => r.p)).toEqual(at.map(r => r.p).sort((a, b) => a - b))
    expect(at[3]!.p).toBeGreaterThan(450)
    expect(at[3]!.p).toBeLessThan(520)
    expect(at[3]!.strength).toBeLessThan(0.1)
    expect(at.every(r => r.fast)).toBe(true)
    expect(rings(REPLAY_MS, 155)).toBeNull()
  })

  it('catches up with the real waves of a strong quake, then follows them until they fade', () => {
    const rings = replay(quake(6))
    const real = wavefront(10)
    expect(rings(0, 150)!.p).toBeLessThan(20)
    expect(rings(REPLAY_MS, 155)).toMatchObject({ ...real(155), fast: false, strength: 1 })
    expect(rings(200e3, 350)!.strength).toBeCloseTo(0.83, 1)
    expect(rings(500e3, WAVE_SECONDS)).toBeNull()
  })

  it('still shows a strong quake that BMKG published very late', () => {
    expect(replay(quake(6))(1000, 900)).toMatchObject({ fast: true })
  })

  it('starts when the waves of a deep quake come up', () => {
    expect(replay({ mag: 4, depth: 600 })(100, 150)!.p).toBeGreaterThan(0)
  })

  it('keeps one ring for readers who want no motion', () => {
    expect(stillRing(replay(quake(3)), 150)).toMatchObject({ s: 0, strength: 1 })
  })
})

it('picks the strongest of those waiting; only a clearly stronger M5 interrupts', () => {
  const [a, b] = [quake(3), quake(4)]
  expect(strongest(null, a)).toBe(a)
  expect(strongest(b, a)).toBe(b)
  expect(strongest(a, b)).toBe(b)
  expect([[5.2, 3], [5.2, 5], [4.9, 2], [6, 5.4]].map(([x, y]) => interrupts(quake(x!), quake(y!)))).toEqual([true, false, false, true])
})

describe('the camera', () => {
  it('zooms out for wider rings', () => {
    const room = { x: 400, y: 300 }
    expect(zoomFor(100, { lat: 0 }, room)).toBeCloseTo(zoomFor(200, { lat: 0 }, room) + 1, 1)
    expect(zoomFor(1000, { lat: 44 }, room)).toBeLessThan(zoomFor(1000, { lat: 0 }, room) - 0.4) // Mercator is larger there
  })

  it('stays on the quake while close and never shows more than the country', () => {
    const country = { center: { lat: -2, lon: 118 }, zoom: 4 }
    const aceh = { lat: 5, lon: 95 }
    expect(viewAt(6, aceh, 6, country)).toEqual({ zoom: 6, center: aceh })
    expect(viewAt(2, aceh, 6, country)).toEqual(country)
  })
})
