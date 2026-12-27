/* Fetching and the live follow mode, with a made-up data service and fake timers. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { drawTrace } from '~/components/detail/seismograms/draw'
import { createRecorder, type Source } from '~/components/detail/seismograms/recorder'
import { processTrace } from '~/components/detail/seismograms/trace'
import { useSeismograms } from '~/components/detail/seismograms/useSeismograms'
import { clearCount, span, verdictWords, type State } from '~/components/detail/seismograms/words'
import { fetchRecords, pictureOf } from '~/lib/seismo/waveforms'
import type { Quake, Seismograph } from '~/types/api'

// the made-up service answers records as JSON instead of miniSEED
vi.mock('~/lib/seismo/miniseed', async original => ({
  ...await original<typeof import('~/lib/seismo/miniseed')>(),
  readRecords: (bytes: ArrayBuffer) => JSON.parse(new TextDecoder().decode(bytes)),
}))

const NOW = Date.parse('2026-12-23T10:00:00Z')
const station = (code: string, lat: number, lon: number, publicData = true): Seismograph => ({ code, name: code, lat, lon, publicData, ...(publicData && { location: '00' }) })
const STATIONS = [
  station('II.KAPI', -5.0142, 119.7517), station('MY.SBM', 2.4529, 112.214), station('MY.KSM', 1.4733, 110.3083), station('IU.DAV', 7.0697, 125.5791),
  station('AU.KNRA', -15.6769, 128.7628), station('PS.KOR', 7.3436, 134.4741),
]
const kapi = STATIONS[0]!
const never = new AbortController().signal

interface Request { sta: string, start: number, end: number, at: number, signal: AbortSignal }
let requests: Request[] = []
let open = 0
let mostOpen = 0
/** How the service answers: after how long, with which status, which stations have nothing, the level of the samples, how
    many different values they have, and when the recordings stop. */
const USUAL = { delay: 2000, status: 200, empty: new Set<string>(), level: 0, values: 101, stops: Infinity }
let service = USUAL

function serve(input: string | URL, init?: RequestInit) {
  const query = new URL(input).searchParams
  const [start, end] = [query.get('starttime'), query.get('endtime')].map(t => Date.parse(`${t}Z`)) as [number, number]
  const signal = init!.signal!
  const request = { sta: query.get('sta')!, start, end, at: Date.now(), signal }
  requests.push(request)
  mostOpen = Math.max(mostOpen, ++open)
  const { delay, status, empty, level, values, stops } = service
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      open -= 1
      const until = Math.min(end, stops, Date.now() - 20e3) // data reaches the service 20 s late
      const records = empty.has(request.sta) || until <= start ? [] : [{ start, rate: 1, samples: Array.from({ length: (until - start) / 1000 }, (_, i) => level + (37 * i) % values) }]
      const answer = end > start ? status : 400 // as EarthScope does
      resolve({ status: answer, ok: answer === 200, arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(records)).buffer })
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
  service = { ...USUAL }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)

let quakes = 0
/** A quake `minutes` old, next to Kappang. */
const quake = (minutes: number): Source => ({ id: `q${quakes++}`, time: new Date(Date.now() - minutes * 60e3).toISOString(), lat: -5, lon: 120, depth: 10, mag: 5 })
// each test that follows a quake gets its own hour, so that nothing is answered from another test's cache
let hour = 1
const nextHour = () => vi.setSystemTime(NOW + hour++ * 3600e3)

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
    const all = Array.from({ length: 8 }, (_, i) => fetchRecords(kapi, ...window(2000 + i), never))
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

  it.each([
    ['a flat line, which a dead instrument goes on sending', 17, 2400, 0],
    ['a quiet instrument', 54, 2400, 1],
    ['too little to tell', 1, 199, 1],
  ])('answers for %s: %i different values in %i samples, %i record', async (_, values, seconds, records) => {
    service.values = values
    const start = NOW - 20_000e3 - values * 1000
    const got = fetchRecords(kapi, start, start + seconds * 1000, never)
    await wait(2)
    await expect(got).resolves.toHaveLength(records)
  })

  it('writes the location code of a station without one as EarthScope does', () => {
    expect(new URL(pictureOf({ ...kapi, location: '' }, NOW - 600e3, NOW, null)).searchParams.get('loc')).toBe('--')
  })

  it('asks a busy service again after a pause', async () => {
    service.status = 503
    const got = fetchRecords(kapi, ...window(5000), never)
    await wait(2)
    service.status = 200
    await wait(4)
    await expect(got).resolves.toHaveLength(1)
    expect(requests).toHaveLength(2)
  })

  it('ends that pause when the reader leaves, so that the next one gets the place at once', async () => {
    service.status = 503
    const left = new AbortController()
    const all = [1, 2, 3].map(i => fetchRecords(kapi, ...window(5000 + i), left.signal).catch(() => 'left'))
    await wait(2)
    service.status = 200
    const next = fetchRecords(kapi, ...window(5004), never)
    left.abort()
    await wait(0)
    const asked = requests.length
    await wait(5) // all places are free again for the tests below, whatever this one finds
    expect(asked).toBe(4)
    expect(await Promise.all(all)).toEqual(['left', 'left', 'left'])
    await expect(next).resolves.toHaveLength(1)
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
  const made: ReturnType<typeof createRecorder>[] = []
  function record(source: Source) {
    const recorder = createRecorder(source, STATIONS, () => {}, 4)
    made.push(recorder)
    recorder.start()
    return recorder
  }
  const asked = () => requests.filter(r => r.sta === 'KAPI')
  beforeEach(nextHour)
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
    recorder.update({ ...source, time: new Date(Date.parse(source.time) - 20e3).toISOString() }, STATIONS)
    const after = recorder.snapshot().shown[0]!
    expect(after.p).toBe(before.p - 20e3)
    expect(after.recording).toMatchObject({ busy: true, status: 'ok' })
    expect(after.recording!.records).not.toHaveLength(0)
  })

  it('goes to the stations near its new place, and keeps the recordings it has', async () => {
    const source = quake(60)
    const recorder = record(source)
    await wait(30)
    recorder.update({ ...source, lat: 6, lon: 125 }, STATIONS.slice(1).map(s => ({ ...s }))) // from a new answer
    const [davao, koror] = recorder.snapshot().shown
    expect([davao, koror].map(s => s!.station.code)).toEqual(['IU.DAV', 'PS.KOR'])
    expect(davao!.recording).toMatchObject({ status: 'ok' }) // was among the four nearest to the first place
    expect(koror!.recording).toMatchObject({ status: 'loading' })
  })

  it('asks nothing of a station whose recordings are not public', async () => {
    const recorder = createRecorder(quake(60), [station('RNFM', -5.1, 120.1, false), ...STATIONS], () => {}, 4)
    made.push(recorder)
    recorder.start()
    await wait(30)
    expect(recorder.snapshot().without.map(s => [s.station.code, s.recording])).toEqual([['RNFM', null]])
    expect(requests.map(r => r.sta)).toEqual(['KAPI', 'SBM', 'KSM', 'DAV'])
  })

  it('passes over a station with nothing and takes the next, until Live is pressed again', async () => {
    service.empty = new Set(['KAPI'])
    const recorder = record(quake(60))
    await wait(30)
    const view = recorder.snapshot()
    expect(view.live).toBe(false)
    expect(view.without.map(s => s.station.code)).toEqual(['II.KAPI'])
    expect(view.shown).toHaveLength(4)
    service.empty = new Set()
    recorder.follow(true)
    await wait(30)
    expect(recorder.snapshot().shown[0]!.station.code).toBe('II.KAPI')
  })

  it('passes over it again, back at the quake after Live', async () => {
    service.empty = new Set(['KAPI'])
    const recorder = record(quake(60))
    const seen = () => recorder.snapshot().shown.map(s => [s.station.code, s.recording!.status])
    await wait(30)
    const before = seen()
    recorder.follow(true)
    await wait(30)
    recorder.follow(false)
    await wait(30)
    expect(seen()).toEqual(before)
  })
})

describe('the row of a station, and the same recording drawn by EarthScope', () => {
  beforeEach(nextHour)
  const scope = { stop: () => {} }
  afterEach(() => scope.stop())
  /** The row a reader sees, as the Overview makes it: one station. */
  function open(source: Source) {
    const made = effectScope()
    scope.stop = () => made.stop()
    const { rows, raw, view } = made.run(() => useSeismograms(() => ({ quake: source as Quake, seismographs: { stations: STATIONS, networks: {} } }), 1))!
    const address = () => new URL(rows.value[0]!.source).searchParams
    const time = (name: string) => Date.parse(`${address().get(name)}Z`)
    return { rows, raw, view, address, time }
  }

  it.each([[3, 'Waves not arrived yet'], [60, 'Not enough data']])('says of a recording that stops before the waves, %i minutes after the quake: %s', async (minutes, words) => {
    const source = quake(minutes)
    service.stops = Date.parse(source.time) + 5e3
    const { rows } = open(source)
    await wait(10)
    expect(rows.value[0]!.words).toBe(words)
  })

  it('is found by station, window and filter', () => {
    expect(pictureOf(kapi, NOW - 600e3, NOW, { lo: 0.5, hi: 4 })).toBe('https://service.earthscope.org/irisws/timeseriesplot/1/query?net=II&sta=KAPI&loc=00&cha=BHZ&starttime=2026-12-23T09:50:00&endtime=2026-12-23T10:00:00&demean=true&bp=0.5-4')
    expect(pictureOf(kapi, NOW - 600e3, NOW, null)).toMatch(/&demean=true$/)
  })

  it('has an address once there is a recording, for what is drawn and with its filter', async () => {
    const { rows, raw, view, address, time } = open(quake(60))
    expect(rows.value[0]!.source).toBe('')
    await wait(10)
    expect(rows.value[0]!.band).toBe('1–8 Hz')
    expect(address().get('sta')).toBe('KAPI')
    expect([time('starttime'), time('endtime')]).toEqual([view.value.from, view.value.to])
    expect(address().get('bp')).toBe('1-8')
    raw.value = true
    expect(address().has('bp')).toBe(false)
  })

  it('ends with the newest data while more is still coming', async () => {
    const { rows, view, time } = open(quake(1))
    await wait(10)
    expect(time('endtime')).toBe(rows.value[0]!.end)
    expect(time('endtime')).toBeLessThan(view.value.now)
    expect(view.value.now).toBeLessThan(view.value.to)
  })

  it('has no filter where the recording lies far from zero: EarthScope would draw the jump at the start, not the quake', async () => {
    service.level = 7_700_000 // Koror on 2026-12-25
    const { rows, address } = open(quake(60))
    await wait(10)
    expect(rows.value[0]!.band).toBe('1–8 Hz')
    expect(address().has('bp')).toBe(false)
  })

  it.each([[8, false], [12, true]])('takes a level of %i times the shaking for far from zero: %s', (level, far) => {
    const samples = Int32Array.from({ length: 2400 }, (_, i) => 1000 * (level + Math.sin((2 * Math.PI * 3 * i) / 20))) // 3 Hz
    expect(processTrace([{ id: '', start: 0, rate: 20, samples, encoding: 3 }], { lo: 1, hi: 8 }, false).offset).toBe(far)
  })

  it('has no address where the recording ends before what is drawn', async () => {
    const source = quake(60)
    service.stops = Date.parse(source.time) - 70e3 // in the lead for the filter
    const { rows, view } = open(source)
    await wait(10)
    expect(rows.value[0]!.end).toBeLessThan(view.value.from)
    expect(rows.value[0]).toMatchObject({ trace: expect.anything(), source: '' })
  })
})

describe('the letters at the marks', () => {
  /** What is written and how far right of the origin line, on a trace of 780 s and 494 px. */
  function letters(p: number, s: number) {
    const written: Record<string, number> = {}
    const nothing = () => {}
    const pen = { setLineDash: nothing, beginPath: nothing, moveTo: nothing, lineTo: nothing, stroke: nothing, fillRect: nothing, measureText: (text: string) => ({ width: 7 * text.length }), fillText: (text: string, at: number) => { written[text] = at - 38 } }
    vi.stubGlobal('window', { devicePixelRatio: 1 })
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '', color: '', fontFamily: '' }))
    const canvas = { clientWidth: 494, clientHeight: 112, getContext: () => pen } as unknown as HTMLCanvasElement
    drawTrace(canvas, { segments: [], rate: 1, from: -60e3, to: 720e3, marks: [{ t: 0, label: '', dash: [] }, { t: p * 1000, label: 'P', dash: [] }, { t: s * 1000, label: 'S', dash: [] }] })
    return written
  }
  const line = (seconds: number) => (seconds / 780) * 494

  it('stand right of their lines', () => {
    const { P, S } = letters(73, 130)
    expect(P! - line(73)).toBeCloseTo(5, -1)
    expect(S! - line(130)).toBeCloseTo(5, -1)
  })

  it('stand together where S follows P within seconds, so that neither hides the other', () => {
    const written = letters(18, 31) // Petropavlovsk, 107 km from the M8.7 of July 2025
    expect(Object.keys(written)).toEqual(['P S'])
    expect(written['P S']! - line(31)).toBeCloseTo(5, -1)
  })
})

describe('words', () => {
  const rows = (...states: State[]) => states.map(state => ({ state }))

  it('writes spans of time', () => {
    expect([span(45), span(125), span(-60)]).toEqual(['45 s', '2 min 05 s', '−1 min 00 s'])
  })

  it('says how far above the noise a station is', () => {
    expect(verdictWords({ state: 'clear', ratio: 3.44, at: 0 })).toBe('Clear, 3.4× the noise')
    expect(verdictWords({ state: 'weak', ratio: 1.2 })).toBe('Too weak to see')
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
