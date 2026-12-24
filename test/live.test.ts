import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LiveMessage, Quake, QuakeList } from '~/types/api'
import { backoff, connectLive } from '~/lib/liveConnection'
import { sameQuake, withMonth, withQuake } from '~/lib/quakeList'

class FakeSocket {
  static OPEN = 1
  static all: FakeSocket[] = []
  static get last() { return FakeSocket.all.at(-1)! }
  readyState = 0
  sent: string[] = []
  onopen?: () => void
  onclose?: () => void
  onmessage?: (e: { data: string }) => void
  constructor(readonly url: string) { FakeSocket.all.push(this) }
  send(text: string) { this.sent.push(text) }
  close() { this.readyState = 3 }
  open() { this.readyState = 1; this.onopen?.() }
  fail() { this.readyState = 3; this.onclose?.() }
  say(message: LiveMessage | 'pong') { this.onmessage?.({ data: message === 'pong' ? message : JSON.stringify(message) }) }
}

const quake = (id: string, minute: number, more: Partial<Quake> = {}): Quake => ({
  id, bmgId: id, wibIds: [], time: `2026-12-18T07:${String(minute).padStart(2, '0')}:00.000Z`, lat: -8, lon: 120, depth: 10, mag: 4,
  place: 'Savu Sea', placeLang: 'en', reviewed: false, phases: 9, felt: null, tsunami: null, firstSeen: '', updatedAt: '', ...more,
})
const ok = { state: 'ok', lastOkAt: null } as const

beforeEach(() => {
  vi.useFakeTimers()
  FakeSocket.all = []
  vi.stubGlobal('WebSocket', FakeSocket)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('backoff', () => {
  it('doubles to 30 s, half of it random', () => {
    expect(backoff(0, 0)).toBe(500)
    expect(backoff(0, 1)).toBe(1000)
    expect(backoff(3, 1)).toBe(8000)
    expect(backoff(50, 0)).toBe(15000)
    expect(backoff(50, 1)).toBe(30000)
    expect(backoff(50, 1, 60e3)).toBe(60000)
  })
})

describe('connectLive', () => {
  const setup = () => {
    const onMessage = vi.fn()
    const onOpen = vi.fn()
    return { onMessage, onOpen, live: connectLive('ws://x', { onMessage, onOpen }) }
  }

  it('reconnects after a drop, and stops when closed', () => {
    const { live, onOpen } = setup()
    FakeSocket.last.open()
    FakeSocket.last.fail()
    expect(onOpen.mock.calls).toEqual([[true], [false]])
    vi.advanceTimersByTime(1000)
    expect(FakeSocket.all).toHaveLength(2)
    live.close()
    vi.advanceTimersByTime(60e3)
    expect(FakeSocket.all).toHaveLength(2)
  })

  it('drops a connection that stops answering pings', () => {
    const { onOpen } = setup()
    FakeSocket.last.open()
    vi.advanceTimersByTime(25e3)
    expect(FakeSocket.last.sent).toEqual(['ping'])
    FakeSocket.last.say('pong')
    vi.advanceTimersByTime(12e3)
    expect(onOpen).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(24e3) // second ping, no answer
    expect(onOpen).toHaveBeenLastCalledWith(false)
  })

  it('waits up to a minute after many refusals', () => {
    vi.spyOn(Math, 'random').mockReturnValue(1)
    setup()
    for (let i = 0; i < 6; i += 1) { FakeSocket.last.fail(); vi.advanceTimersByTime(60e3) }
    FakeSocket.last.fail()
    const before = FakeSocket.all.length
    vi.advanceTimersByTime(59e3)
    expect(FakeSocket.all).toHaveLength(before)
    vi.advanceTimersByTime(1000)
    expect(FakeSocket.all).toHaveLength(before + 1)
  })

  it('wakes at once when the network returns', () => {
    const { live } = setup()
    for (let i = 0; i < 6; i += 1) { FakeSocket.last.fail(); vi.advanceTimersByTime(60e3) }
    FakeSocket.last.fail()
    const before = FakeSocket.all.length
    live.wake()
    expect(FakeSocket.all).toHaveLength(before + 1)
  })
})

describe('withQuake', () => {
  it('keeps newest first and replaces the same quake', () => {
    const list = [quake('c', 3), quake('a', 1)]
    expect(withQuake(list, quake('b', 2)).map(q => q.id)).toEqual(['c', 'b', 'a'])
    expect(withQuake(list, quake('a', 1, { mag: 5 }))).toHaveLength(2)
  })
  it('follows an id that changes from the alert id to the inner id', () => {
    const before = quake('20261208080640', 1, { bmgId: null, wibIds: ['20261208080640'] })
    const after = quake('bmg2026xzcq', 1, { wibIds: ['20261208080346', '20261208080640'] })
    expect(sameQuake(before, after)).toBe(true)
    expect(withQuake([before], after).map(q => q.id)).toEqual(['bmg2026xzcq'])
  })
})

describe('useQuakes', () => {
  let list: QuakeList
  const fetched = vi.fn(async () => new Response(JSON.stringify(list)))
  const settle = () => vi.advanceTimersByTimeAsync(0)
  const start = async () => {
    vi.resetModules()
    vi.stubGlobal('fetch', fetched)
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible', createElement: () => ({}) }))
    const { startQuakes, useQuakes } = await import('~/composables/useQuakes')
    const stop = startQuakes()
    return { ...useQuakes(), stop }
  }
  beforeEach(() => {
    fetched.mockClear()
    list = { seq: 10, generatedAt: '', allSince: null, source: ok, quakes: [quake('a', 1)] }
  })

  it('applies pushed quakes in order without refetching', async () => {
    const { quakes, onQuake, state, stop } = await start()
    const seen = vi.fn()
    onQuake(seen)
    await settle()
    FakeSocket.last.open()
    FakeSocket.last.say({ type: 'hello', seq: 10, serverTime: '', source: ok })
    FakeSocket.last.say({ type: 'quake', seq: 11, kind: 'new', quake: quake('b', 2), changed: [] })
    expect(quakes.value.map(q => q.id)).toEqual(['b', 'a'])
    expect(seen).toHaveBeenCalledTimes(1)
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(state.value).toBe('live')
    stop()
  })

  it('refetches on a gap and on a hello it does not recognise', async () => {
    const { quakes, stop } = await start()
    await settle()
    FakeSocket.last.open()
    FakeSocket.last.say({ type: 'quake', seq: 13, kind: 'new', quake: quake('d', 4), changed: [] })
    expect(fetched).toHaveBeenCalledTimes(2)
    list = { ...list, seq: 13, quakes: [quake('d', 4), quake('c', 3), quake('a', 1)] }
    await settle()
    list = { ...list, seq: 14, quakes: [quake('d', 4)] } // two were withdrawn
    FakeSocket.last.say({ type: 'hello', seq: 14, serverTime: '', source: ok })
    await settle()
    expect(fetched).toHaveBeenCalledTimes(3)
    expect(quakes.value.map(q => q.id)).toEqual(['d'])
    stop()
  })

  it('keeps what was pushed while the list was loading', async () => {
    const { quakes, stop } = await start()
    FakeSocket.last.open()
    FakeSocket.last.say({ type: 'quake', seq: 10, kind: 'update', quake: quake('a', 1, { mag: 9 }), changed: ['mag'] })
    FakeSocket.last.say({ type: 'quake', seq: 11, kind: 'new', quake: quake('b', 2), changed: [] })
    await settle()
    expect(quakes.value.map(q => [q.id, q.mag])).toEqual([['b', 4], ['a', 4]])
    stop()
  })

  it('shows late, down and offline, and clears them', async () => {
    const { state, stop } = await start()
    expect(state.value).toBe('connecting')
    await settle()
    FakeSocket.last.open()
    FakeSocket.last.say({ type: 'status', source: { state: 'late', lastOkAt: null } })
    expect(state.value).toBe('late')
    FakeSocket.last.say({ type: 'status', source: ok })
    expect(state.value).toBe('live')
    FakeSocket.last.fail()
    expect(state.value).toBe('offline')
    vi.advanceTimersByTime(1000)
    FakeSocket.last.open()
    expect(state.value).toBe('live')
    stop()
  })

  it('does not call the first connection lost while it is still opening', async () => {
    const { state, stop } = await start()
    await settle()
    expect(state.value).toBe('connecting')
    await vi.advanceTimersByTimeAsync(9000)
    expect(state.value).toBe('connecting')
    FakeSocket.last.open()
    expect(state.value).toBe('live')
    FakeSocket.last.fail()
    expect(state.value).toBe('offline')
    stop()
  })

  it('says so when the first connection fails, or takes over 10 s', async () => {
    const first = await start()
    await settle()
    FakeSocket.last.fail()
    expect(first.state.value).toBe('offline')
    first.stop()
    const second = await start()
    await vi.advanceTimersByTimeAsync(10e3)
    expect(second.state.value).toBe('offline')
    second.stop()
  })

  it('keeps trying when the first load fails', async () => {
    fetched.mockRejectedValueOnce(new TypeError('failed'))
    const { phase, quakes, stop } = await start()
    await settle()
    expect(phase.value).toBe('failed')
    await vi.advanceTimersByTimeAsync(1000)
    expect(phase.value).toBe('ready')
    expect(quakes.value).toHaveLength(1)
    stop()
  })
})

describe('useQuakes without a socket', () => {
  const NOW = Date.parse('2026-12-18T07:30:00.000Z')
  const warning = { subject: 'Warning Tsunami PD-1', headline: 'Siaga', ended: false }
  let list: QuakeList
  const fetched = vi.fn(async () => new Response(JSON.stringify(list)))
  const play = vi.fn()
  let visibility: string
  const start = async () => {
    vi.resetModules()
    vi.stubGlobal('fetch', fetched)
    vi.stubGlobal('window', new EventTarget())
    const page = Object.assign(new EventTarget(), { createElement: () => ({}) })
    vi.stubGlobal('document', Object.defineProperty(page, 'visibilityState', { get: () => visibility }))
    vi.doMock('~/composables/useSound', () => ({ useSound: () => ({ play }) }))
    const { startQuakes, useQuakes } = await import('~/composables/useQuakes')
    const { startAreaAlert } = await import('~/composables/useAreaAlert')
    const seen = vi.fn()
    useQuakes().onQuake(({ message }) => seen(message.kind, message.quake.id, message.changed))
    startAreaAlert()
    const stop = startQuakes()
    await vi.advanceTimersByTimeAsync(0)
    return { ...useQuakes(), seen, stop }
  }
  /** The first poll comes 35 s after the socket is gone, then one a minute. */
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  beforeEach(() => {
    vi.setSystemTime(NOW)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    fetched.mockClear()
    play.mockClear()
    visibility = 'visible'
    list = { seq: 10, generatedAt: '', allSince: null, source: ok, quakes: [quake('a', 10)] }
  })
  afterEach(() => { vi.doUnmock('~/composables/useSound') })

  it('loads the list again until the socket opens', async () => {
    const { state, seen, stop } = await start()
    await pass(34e3)
    expect(fetched).toHaveBeenCalledTimes(1)
    await pass(1000)
    expect(fetched).toHaveBeenCalledTimes(2)
    await pass(60e3)
    expect(fetched).toHaveBeenCalledTimes(3)
    expect(state.value).toBe('offline')
    expect(seen).not.toHaveBeenCalled()
    FakeSocket.last.open()
    for (let i = 0; i < 12; i += 1) { await pass(25e3); FakeSocket.last.say('pong') }
    expect(fetched).toHaveBeenCalledTimes(3)
    expect(play).not.toHaveBeenCalled()
    stop()
  })

  it('starts counting when the socket is lost, and failed reconnects do not put it off', async () => {
    const { stop } = await start()
    FakeSocket.last.open()
    await pass(20e3)
    FakeSocket.last.fail()
    for (let i = 0; i < 6; i += 1) { await pass(5e3); FakeSocket.last.fail() }
    expect(fetched).toHaveBeenCalledTimes(1)
    await pass(5e3)
    expect(fetched).toHaveBeenCalledTimes(2)
    stop()
  })

  it('announces new quakes and tsunami messages once, oldest first', async () => {
    const { quakes, seen, stop } = await start()
    list = { ...list, seq: 12, quakes: [quake('b', 20), quake('a', 10, { tsunami: warning })] }
    await pass(35e3)
    expect(seen.mock.calls).toEqual([['update', 'a', ['tsunami']], ['new', 'b', []]])
    expect(play.mock.calls).toEqual([['tsunami'], ['quake']])
    expect(quakes.value.map(q => q.id)).toEqual(['b', 'a'])

    await pass(60e3) // the same list again
    FakeSocket.last.open()
    FakeSocket.last.say({ type: 'hello', seq: 12, serverTime: '', source: ok })
    FakeSocket.last.say({ type: 'quake', seq: 12, kind: 'new', quake: quake('b', 20), changed: [] })
    expect(seen).toHaveBeenCalledTimes(2)
    stop()
  })

  it('stays silent about revisions and quakes that BMKG adds late', async () => {
    const { quakes, stop } = await start()
    vi.setSystemTime(NOW + 3600e3)
    list = { ...list, seq: 12, quakes: [quake('a', 10, { mag: 6 }), quake('old', 5)] }
    await pass(35e3)
    expect(quakes.value.map(q => [q.id, q.mag])).toEqual([['a', 6], ['old', 4]])
    expect(play).not.toHaveBeenCalled()
    stop()
  })

  it('does not announce what a plain refetch brings', async () => {
    const { seen, stop } = await start()
    FakeSocket.last.open()
    list = { ...list, seq: 12, quakes: [quake('b', 20), quake('a', 10)] }
    FakeSocket.last.say({ type: 'hello', seq: 12, serverTime: '', source: ok })
    await pass(0)
    expect(fetched).toHaveBeenCalledTimes(2)
    expect(seen).not.toHaveBeenCalled()
    stop()
  })

  it('refetches after a hello that came while a poll was on its way, even a failed one', async () => {
    const { quakes, stop } = await start()
    let fail!: (why: Error) => void
    fetched.mockReturnValueOnce(new Promise((_, reject) => { fail = reject }))
    await pass(35e3)
    FakeSocket.last.open()
    list = { ...list, seq: 11, quakes: [quake('b', 20), quake('a', 10)] }
    FakeSocket.last.say({ type: 'hello', seq: 11, serverTime: '', source: ok })
    fail(new TypeError('failed'))
    await pass(0)
    expect(fetched).toHaveBeenCalledTimes(3)
    expect(quakes.value).toHaveLength(2)
    stop()
  })

  it('leaves a failed poll to the next one', async () => {
    const { stop } = await start()
    fetched.mockRejectedValueOnce(new TypeError('failed'))
    await pass(35e3)
    await pass(59e3)
    expect(fetched).toHaveBeenCalledTimes(2)
    await pass(1000)
    expect(fetched).toHaveBeenCalledTimes(3)
    stop()
  })

  it('waits while the page is hidden, and stops with it', async () => {
    const { stop } = await start()
    visibility = 'hidden'
    await pass(300e3)
    expect(fetched).toHaveBeenCalledTimes(1)
    visibility = 'visible'
    await pass(60e3)
    expect(fetched).toHaveBeenCalledTimes(2)
    stop()
    await pass(300e3)
    expect(fetched).toHaveBeenCalledTimes(2)
  })
})

describe('withMonth', () => {
  const live = [quake('c', 30, { mag: 4.6 }), quake('b', 20, { mag: 2.1 }), quake('a', 10, { mag: null })]
  it('keeps one lower limit and adds only what is older than the live list', () => {
    const month = [quake('withdrawn', 25, { mag: 5 }), quake('old', 5, { mag: 4.5 }), quake('older', 1, { mag: 6 })]
    expect(withMonth(live, month).map(q => q.id)).toEqual(['c', 'old', 'older'])
  })
  it('never lists a quake twice when its time was revised', () => {
    expect(withMonth(live, [quake('c', 2, { mag: 4.6 })]).map(q => q.id)).toEqual(['c'])
  })
  it('has every size on request', () => {
    const month = [quake('b', 20, { mag: 2.1 }), quake('old', 5, { mag: 1.9 }), quake('older', 1, { mag: null })]
    expect(withMonth(live, month, true).map(q => q.id)).toEqual(['c', 'b', 'a', 'old', 'older'])
    expect(withMonth(live, month).map(q => q.id)).toEqual(['c'])
  })
})
