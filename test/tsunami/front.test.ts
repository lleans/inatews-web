// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import type { TsunamiEvent } from '~/types/api'
import { useFront } from '~/components/tsunami/useFront'
import { loadFront } from '~/lib/tsunami/layers'
import type { TsunamiLayers } from '~/lib/tsunami/mapLayers'
import { eventState } from '~/lib/tsunami/state'

vi.mock('~/lib/tsunami/layers', () => ({ loadFront: vi.fn(async () => ({ width: 1, height: 1, data: new Float32Array(2), marks: [] })) }))

const QUAKE = Date.UTC(2026, 5, 7, 23, 37)
const DAY = 24 * 3600e3
const event = (more: Partial<TsunamiEvent> = {}): TsunamiEvent => ({
  id: '1', quakeId: null, state: 'ended', time: new Date(QUAKE).toISOString(), lat: 5.79, lon: 125.14, depth: 47, mag: 7.7, place: '', placeLang: 'id', messages: [], ...more,
})

let scope: EffectScope
let calm = false
const clocks: (number | null)[] = []
const lines: boolean[] = []
function open(first: TsunamiEvent, lined = ref(false)) {
  const shown = shallowRef<TsunamiEvent | null>(first)
  const layers = { setFront: vi.fn(), setClock: (now: number | null) => clocks.push(now), setLines: (on: boolean) => lines.push(on), drawn: async () => {} } as unknown as TsunamiLayers
  scope = effectScope()
  return { shown, front: scope.run(() => useFront(shown, ref([]), shallowRef(layers), lined))! }
}
function hide(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', (media: string) => Object.assign(new EventTarget(), { media, matches: calm && media.includes('reduce') }))
  vi.mocked(loadFront).mockClear()
  clocks.length = 0
  lines.length = 0
  calm = false
  hide(false)
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the front on the map', () => {
  it('plays once when a past event opens, stops at its end, and again when asked', async () => {
    const { front } = open(event())
    await vi.advanceTimersByTimeAsync(4000)
    expect(front.playing.value).toBe(true)
    expect(front.minutes.value).toBeGreaterThan(10)
    await vi.advanceTimersByTimeAsync(9000)
    expect([front.playing.value, front.minutes.value, clocks.at(-1)]).toEqual([false, null, null])
    clocks.length = 0
    await vi.advanceTimersByTimeAsync(30e3)
    expect(clocks).toEqual([]) // at rest nothing asks the map to draw
    await front.play()
    expect(front.playing.value).toBe(true)
  })

  it('never plays, loads, moves or draws a line for a warning in force, nor where no depth is known', async () => {
    for (const closed of [event({ state: 'active' }), event({ lat: 36, lon: 15 })]) {
      const { front } = open(closed, ref(true))
      await vi.advanceTimersByTimeAsync(15e3)
      await front.play()
      await front.seek(30)
      expect([front.available.value, front.playing.value, front.minutes.value]).toEqual([false, false, null])
      scope.stop()
    }
    expect(loadFront).not.toHaveBeenCalled()
    expect(lines).not.toContain(true)
  })

  it('draws the lines at once, also for a reader who asked for less motion, and takes them away when BMKG warns again', async () => {
    calm = true
    const lined = ref(true)
    const { shown, front } = open(event(), lined)
    await vi.advanceTimersByTimeAsync(0)
    expect([loadFront].map(f => vi.mocked(f).mock.calls.length)).toEqual([1])
    expect([lines.at(-1), front.state.value, front.minutes.value]).toEqual([true, 'ready', null])
    lined.value = false
    await nextTick()
    expect(lines.at(-1)).toBe(false)
    lined.value = true
    shown.value = event({ state: 'active' })
    await nextTick()
    expect(lines.at(-1)).toBe(false)
    expect(loadFront).toHaveBeenCalledTimes(1)
  })

  it('stops and leaves the map when BMKG warns again', async () => {
    const { shown, front } = open(event())
    await vi.advanceTimersByTimeAsync(4000)
    shown.value = event({ state: 'active' })
    await nextTick()
    expect([front.playing.value, front.minutes.value, clocks.at(-1)]).toEqual([false, null, null])
    await front.seek(30)
    expect(front.minutes.value).toBeNull()
  })

  it('does not start when the warning on screen ends', async () => {
    const { shown, front } = open(event({ state: 'active' }))
    await vi.advanceTimersByTimeAsync(3000)
    shown.value = event()
    await vi.advanceTimersByTimeAsync(5000)
    expect([front.available.value, front.playing.value]).toEqual([true, false])
  })

  it('waits for a hidden tab to be looked at, and pauses when it is left', async () => {
    hide(true)
    const { front } = open(event())
    await vi.advanceTimersByTimeAsync(5000)
    expect(loadFront).not.toHaveBeenCalled()
    hide(false)
    await vi.advanceTimersByTimeAsync(4000)
    expect(front.playing.value).toBe(true)
    hide(true)
    await nextTick()
    expect(front.playing.value).toBe(false)
  })

  it('does not start by itself for a reader who asked for less motion', async () => {
    calm = true
    const { front } = open(event())
    await vi.advanceTimersByTimeAsync(5000)
    expect([front.calm.value, front.playing.value]).toEqual([true, false])
    await front.play()
    expect(front.playing.value).toBe(true)
  })
})

describe('an event\'s state', () => {
  const message = { sentAt: new Date(QUAKE + 3600e3).toISOString() } as TsunamiEvent['messages'][number]
  it('counts a day from the newest message, then says that BMKG never closed it', () => {
    const warned = event({ state: 'active', messages: [message] })
    expect(eventState(warned, QUAKE + DAY)).toBe('active')
    expect(eventState(warned, QUAKE + DAY + 3600e3)).toBe('unknown')
  })
  it('never makes a closed or an unclosed one active', () => {
    for (const state of ['ended', 'unknown'] as const) expect(eventState(event({ state, messages: [message] }), QUAKE)).toBe(state)
  })
})
