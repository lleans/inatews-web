/* Fetching and the live follow mode, with a made-up data service and fake timers. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRecorder, type Source } from '~/components/detail/seismograms/recorder'
import { clearCount, span, verdictWords, type State } from '~/components/detail/seismograms/words'
import { STATIONS } from '~/lib/seismo/openStations'
import { fetchRecords } from '~/lib/seismo/waveforms'

// the made-up service answers records as JSON instead of miniSEED
vi.mock('~/lib/seismo/miniseed', () => ({ readRecords: (bytes: ArrayBuffer) => JSON.parse(new TextDecoder().decode(bytes)) }))

const NOW = Date.parse('2026-12-23T10:00:00Z')
const kapi = STATIONS[0]!
const never = new AbortController().signal

interface Request { sta: string, start: number, end: number, at: number, signal: AbortSignal }
let requests: Request[] = []
let open = 0
let mostOpen = 0
/** How the service answers: after how long, with which status, and which stations have nothing. */
let service = { delay: 2000, status: 200, empty: new Set<string>() }

function serve(input: string | URL, init?: RequestInit) {
  const query = new URL(input).searchParams
  const [start, end] = [query.get('starttime'), query.get('endtime')].map(t => Date.parse(`${t}Z`)) as [number, number]
  const signal = init!.signal!
  const request = { sta: query.get('sta')!, start, end, at: Date.now(), signal }
  requests.push(request)
  mostOpen = Math.max(mostOpen, ++open)
  const { delay, status, empty } = service
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      open -= 1
      const until = Math.min(end, Date.now() - 20e3) // data reaches the service 20 s late
      const records = empty.has(request.sta) || until <= start ? [] : [{ start, rate: 1, samples: Array(Math.floor((until - start) / 1000)).fill(0) }]
      resolve({ status, ok: status === 200, arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(records)).buffer })
    }, delay)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      open -= 1
      reject(signal.reason)
    })
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  vi.stubGlobal('fetch', serve)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  requests = []
  open = 0
  mostOpen = 0
  service = { delay: 2000, status: 200, empty: new Set() }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)

describe('fetching', () => {
  const window = (ago: number) => [NOW - (ago + 100) * 1000, NOW - ago * 1000] as const

  it('asks for the vertical channel and keeps settled windows only', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      urls.push(url)
      return serve(url, init)
    })
    for (const ago of [1000, 1000, 60, 60]) {
      const got = fetchRecords(kapi, ...window(ago), never)
      await wait(2)
      await got
    }
    expect(urls[0]).toBe('https://service.earthscope.org/fdsnws/dataselect/1/query?net=II&sta=KAPI&loc=00&cha=BHZ&starttime=2026-12-23T09:41:40&endtime=2026-12-23T09:43:20&nodata=404')
    expect(urls).toHaveLength(3) // the old window once, the fresh one twice
  })

  it('makes at most 3 requests at once', async () => {
    const all = STATIONS.slice(0, 8).map((s, i) => fetchRecords(s, ...window(2000 + i), never))
    await wait(10)
    await Promise.all(all)
    expect(requests).toHaveLength(8)
    expect(mostOpen).toBe(3)
  })

  it('answers [] when the service has nothing, and says what went wrong in words', async () => {
    const ask = async (status: number, ago: number) => {
      service.status = status
      const got = fetchRecords(kapi, ...window(ago), never)
      got.catch(() => {})
      await wait(2)
      return got
    }
    await expect(ask(404, 3000)).resolves.toEqual([])
    await expect(ask(500, 3001)).rejects.toThrow('the data service answered 500')
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
    await expect(fetchRecords(kapi, ...window(3002), never)).rejects.toThrow('could not be reached')
  })

  it('gives up after 45 s', async () => {
    const limit = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)
    service.delay = 60e3
    const got = fetchRecords(kapi, ...window(4000), never)
    got.catch(() => {})
    await wait(1)
    limit.abort()
    await expect(got).rejects.toThrow('took more than 45 s')
    expect(timeout).toHaveBeenCalledWith(45e3)
  })
})

describe('following a quake live', () => {
  let n = 0
  /** A quake `minutes` old, next to Kappang. */
  const quake = (minutes: number): Source => ({ id: `q${n++}`, time: new Date(Date.now() - minutes * 60e3).toISOString(), lat: -5, lon: 120, depth: 10, mag: 5 })
  const made: ReturnType<typeof createRecorder>[] = []
  function record(source: Source) {
    const recorder = createRecorder(source, () => {}, 4)
    made.push(recorder)
    recorder.start()
    return recorder
  }
  const asked = () => requests.filter(r => r.sta === 'KAPI')
  // each test gets its own hour, so that nothing is answered from another test's cache
  let hour = 1
  beforeEach(() => vi.setSystemTime(NOW + hour++ * 3600e3))
  afterEach(async () => {
    made.splice(0).forEach(r => r.dispose())
    await wait(1)
  })

  it('starts on its own for a new quake and asks again every 30 s, from where the data stops', async () => {
    const recorder = record(quake(2))
    await wait(10)
    expect(recorder.snapshot()).toMatchObject({ live: true, rolling: false, recent: true })
    expect(asked()).toHaveLength(1)
    await wait(30)
    expect(asked()).toHaveLength(2)
    const [first, second] = asked() as [Request, Request]
    expect(second.at - first.at).toBe(30e3)
    expect(second.start).toBeGreaterThan(first.start)
    expect(second.start).toBeLessThan(first.end)
    expect(mostOpen).toBeLessThanOrEqual(3)
  })

  it('turns into the last 10 minutes once the quake is 15 minutes old', async () => {
    const recorder = record(quake(14))
    await wait(100)
    const now = recorder.snapshot()
    expect(now).toMatchObject({ live: true, rolling: true, recent: false })
    expect(now.to - now.from).toBe(600e3)
  })

  it('stops by itself after 30 minutes', async () => {
    const recorder = record(quake(1))
    await wait(30 * 60 - 1)
    expect(recorder.snapshot().live).toBe(true)
    await wait(90)
    expect(recorder.snapshot()).toMatchObject({ live: false, stopped: true })
    const made = requests.length
    await wait(300)
    expect(requests).toHaveLength(made)
  })

  it('pauses while the page is hidden', async () => {
    const recorder = record(quake(1))
    await wait(1)
    recorder.setHidden(true)
    expect(requests.every(r => r.signal.aborted)).toBe(true)
    const before = requests.length
    await wait(300)
    expect(requests).toHaveLength(before)
    recorder.setHidden(false)
    await wait(1)
    expect(requests.length).toBeGreaterThan(before)
  })

  it('cancels what is running when the tab is left', async () => {
    const recorder = record(quake(1))
    await wait(1)
    expect(open).toBe(3)
    recorder.dispose()
    await wait(120)
    expect(open).toBe(0)
    expect(requests).toHaveLength(3) // the fourth, still queued, was never sent
  })

  it('stays off on the next visit when the reader switched it off', async () => {
    const source = quake(1)
    record(source).follow(false)
    await wait(1)
    expect(record(source).snapshot().live).toBe(false)
  })

  it('keeps the traces on screen while asking again after a revision', async () => {
    const source = quake(60)
    const recorder = record(source)
    await wait(30)
    const before = recorder.snapshot().shown[0]!
    recorder.update({ ...source, time: new Date(Date.parse(source.time) - 20e3).toISOString() })
    const after = recorder.snapshot().shown[0]!
    expect(after.p).toBe(before.p - 20e3)
    expect(after.recording).toMatchObject({ busy: true, status: 'ok' })
    expect(after.recording!.records).not.toHaveLength(0)
  })

  it('passes over a station with nothing and takes the next, until Live is pressed again', async () => {
    service.empty = new Set(['KAPI'])
    const recorder = record(quake(60))
    await wait(30)
    const view = recorder.snapshot()
    expect(view.live).toBe(false)
    expect(view.empty.map(s => s.station.sta)).toEqual(['KAPI'])
    expect(view.shown).toHaveLength(4)
    service.empty = new Set()
    recorder.follow(true)
    await wait(30)
    expect(recorder.snapshot().shown[0]!.station.sta).toBe('KAPI')
  })
})

describe('words', () => {
  const rows = (...states: State[]) => states.map(state => ({ state }))

  it('writes spans of time', () => {
    expect([span(45), span(125), span(-60)]).toEqual(['45 s', '2 min 05 s', '−1 min 00 s'])
  })

  it('says how far above the noise a station is', () => {
    expect(verdictWords({ state: 'clear', ratio: 3.44, at: 0 })).toBe('Clear, 3.4× the noise')
    expect(verdictWords({ state: 'weak', ratio: 1.2 })).toBe('Too weak to see here')
  })

  it('counts clear stations among those it could judge', () => {
    expect(clearCount(rows('clear', 'clear', 'weak', 'weak'))).toEqual({ clear: 2, of: 4 })
    expect(clearCount(rows('weak', 'unknown', 'error'))).toEqual({ clear: 0, of: 1 })
  })

  it('gives no count while one may still change, or none could be judged', () => {
    expect(clearCount(rows('clear', 'loading'))).toBeNull()
    expect(clearCount(rows('clear', 'waiting'))).toBeNull()
    expect(clearCount(rows('unknown', 'error'))).toBeNull()
    expect(clearCount([])).toBeNull()
  })
})
