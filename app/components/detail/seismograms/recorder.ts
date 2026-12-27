/* Which stations are shown, what is asked for them, and the live follow mode. No Vue, no DOM. */

import type { Seismograph } from '~/types/api'
import { chooseBand, leadSeconds, type Band } from '~/lib/seismo/signal'
import { arrivalTimes, TABLE_END, type Arrival } from '~/lib/seismo/travelTimes'
import { fetchRecords, recordEnd, SETTLED, type Records } from '~/lib/seismo/waveforms'
import { haversine } from '~/lib/geo'

const MORE = 3
const WITHOUT = 3 // stations without a recording, at most
export const BEFORE = 60e3 // drawn before the origin time
const RECENT = 15 * 60e3 // quakes younger than this can be followed live
const ROLLING = 600e3 // width of "live now"
const REFRESH = 30e3
const LIVE_LIMIT = 30 * 60e3 // stop on our own, to be gentle with the service
/** Seconds drawn at least. A big quake goes on shaking a near station long after the S wave: this is about when it fell
    to a fifth of its strongest, in recordings of M6.4 to M8.7 at 110 to 650 km (2026-12-25). */
const lasting = (mag: number | null) => ((mag ?? 0) >= 7.5 ? 720 : (mag ?? 0) >= 7 ? 420 : 180)

export interface Source { id: string, time: string, lat: number, lon: number, depth: number | null, mag: number | null }

export interface Recording {
  records: Records
  /** The range held, and the end of what was last asked for (ms). */
  from: number
  until: number
  asked: number
  busy: boolean
  status: 'idle' | 'loading' | 'ok' | 'nodata' | 'error'
  error: string
}

interface Placed { km: number, band: Band, travel: Arrival, p: number, s: number }
interface Row extends Placed { station: Seismograph, data: { quake?: Recording, live?: Recording } }
export interface Shown extends Placed { station: Seismograph, recording: Recording | null }

export interface Snapshot {
  live: boolean
  /** Live on an older quake: the last 10 minutes, without arrival marks. */
  rolling: boolean
  /** Live ended on its own after the time limit. */
  stopped: boolean
  hidden: boolean
  recent: boolean
  origin: number
  now: number
  from: number
  to: number
  shown: Shown[]
  /** Nearer than all of these, but without a recording: none is public, or the service has nothing for this time. */
  without: Shown[]
  hasMore: boolean
}

/** Quakes whose reader switched live off, so a new visit leaves it off. */
const switchedOff = new Set<string>()

function place(station: Seismograph, quake: Source): Placed {
  const km = haversine(quake, station)
  const travel = arrivalTimes(station.code, km, quake.depth)
  const origin = Date.parse(quake.time)
  return { km, travel, band: chooseBand(quake.mag, km), p: origin + travel.p * 1000, s: origin + travel.s * 1000 }
}

/** Nearest first, as far away as we can say when the waves got there. Those in `held` keep their recordings. */
const nearest = (stations: Seismograph[], quake: Source, held: Row[] = []): Row[] => stations
  .map(station => ({ station, ...place(station, quake), data: held.find(row => row.station.code === station.code)?.data ?? {} }))
  .filter(({ km }) => km <= TABLE_END)
  .sort((a, b) => a.km - b.km)

export function createRecorder(source: Source, stations: Seismograph[], onChange: () => void, count: number) {
  let quake = source
  let origin = Date.parse(quake.time)
  let rows = nearest(stations, quake)

  let dead = false
  let hidden = false
  let live = false
  let liveSince = 0
  let stopped = false
  let now = Date.now() // end of what has been asked for; moves only on a new live cycle
  let abort = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined

  const isRecent = () => now - origin < RECENT
  const rolling = () => live && !isRecent()
  const mode = () => (rolling() ? 'live' : 'quake')

  /** The nearest stations with a recording, as far as is known yet, and those without one that are nearer still. */
  function choose() {
    const open = rows.filter(row => row.station.publicData && row.data[mode()]?.status !== 'nodata')
    const nearer = rows.slice(0, open[0] && rows.indexOf(open[0]))
    return { shown: open.slice(0, count), without: nearer.slice(0, WITHOUT), hasMore: open.length > count }
  }

  /** Long enough for the S wave and some of its tail at the farthest station shown, and for the shaking of a big quake. */
  function frame(shown: Row[]) {
    if (rolling()) return { from: now - ROLLING, to: now }
    const farthest = Math.max(0, ...shown.map(r => r.travel.s))
    const length = Math.min(1800, Math.max(lasting(quake.mag), Math.ceil((farthest * 1.4 + 60) / 30) * 30))
    const to = origin + length * 1000
    return { from: origin - BEFORE, to: live ? Math.max(to, now) : to }
  }

  async function load(row: Row, key: 'quake' | 'live', from: number, to: number, signal: AbortSignal) {
    let d = row.data[key]
    // Outside what is held: ask again from the start, and keep showing what there is meanwhile.
    if (!d || from < d.from - 1000 || from > d.until) {
      d = row.data[key] = { records: d?.records ?? [], from, until: from, asked: from, busy: false, status: 'loading', error: '' }
    }
    d.asked = to
    d.busy = true
    d.status = d.records.length ? 'ok' : 'loading'
    try {
      const got = await fetchRecords(row.station, d.until, to, signal)
      if (signal.aborted) return
      d.records = d.records.concat(got).filter(r => recordEnd(r) > from)
      // Settled data is complete; newer data is asked for again from where it stops.
      d.until = to < Date.now() - SETTLED ? to : Math.max(d.from, Math.min(to, d.records.reduce((a, r) => Math.max(a, recordEnd(r)), 0)))
      d.status = d.records.length ? 'ok' : 'nodata'
      d.error = ''
    } catch (e) {
      if (signal.aborted) return // stopRequests() has tidied up
      console.warn(row.station.code, e)
      d.error = e instanceof Error ? e.message : String(e)
      d.status = d.records.length ? 'ok' : 'error'
    }
    d.busy = false
  }

  /** Ask for whatever the current view still lacks. Runs again after every answer. */
  function pump(): Promise<unknown> {
    if (dead) return Promise.resolve()
    const { shown } = choose()
    const view = frame(shown)
    const key = mode()
    const { signal } = abort
    const to = rolling() ? now : Math.min(view.to, now)
    const jobs: Promise<unknown>[] = []
    for (const row of shown) {
      const from = view.from - leadSeconds(row.band) * 1000
      const d = row.data[key]
      if (d && (d.busy || d.status === 'error')) continue
      if (d && d.status !== 'idle' && to - d.asked < 1000 && from >= d.from - 1000) continue
      if (to <= from) continue
      jobs.push(load(row, key, from, to, signal).then(() => (dead || signal.aborted ? undefined : pump())))
    }
    onChange()
    return Promise.all(jobs)
  }

  function stopRequests() {
    clearTimeout(timer)
    abort.abort()
    abort = new AbortController()
    for (const row of rows) {
      for (const d of Object.values(row.data)) {
        if (!d.busy) continue
        d.busy = false
        d.asked = d.until
        if (d.status === 'loading') d.status = 'idle'
      }
    }
  }

  async function cycle() {
    const started = Date.now()
    if (started - liveSince > LIVE_LIMIT) {
      setLive(false)
      stopped = true
      return onChange()
    }
    const { signal } = abort
    now = started
    // A failed station gets another try each round. One with no data stays skipped until
    // Live is pressed again, so the list does not jump about every 30 s.
    for (const row of rows) {
      const d = row.data[mode()]
      if (d?.status === 'error') d.status = 'idle'
    }
    await pump()
    if (dead || signal.aborted) return
    timer = setTimeout(cycle, Math.max(5e3, REFRESH - (Date.now() - started)))
  }

  function setLive(on: boolean) {
    if (on === live) return
    stopRequests()
    live = on
    stopped = false
    liveSince = Date.now()
    now = Date.now()
    for (const row of rows) {
      // one with nothing is asked again, from the start: after its end no time is left to ask for
      for (const d of Object.values(row.data)) if (d.status === 'nodata') Object.assign(d, { status: 'idle', until: d.from })
    }
    if (on && !hidden) cycle()
    else pump()
  }

  return {
    /** A new quake is followed from the start, unless the reader switched that off. */
    start() {
      if (isRecent() && !switchedOff.has(quake.id)) setLive(true)
      else pump()
    },
    /** The reader's choice between "This quake" and "Live". */
    follow(on: boolean) {
      if (on) switchedOff.delete(quake.id)
      else switchedOff.add(quake.id)
      setLive(on)
    },
    /** BMKG revised the quake, or other stations are the nearest: keep what is already held, ask for the rest. */
    update(next: Source, stations: Seismograph[]) {
      quake = next
      origin = Date.parse(quake.time)
      rows = nearest(stations, quake, rows)
      pump()
    },
    setHidden(next: boolean) {
      if (next === hidden) return
      hidden = next
      if (!live) return
      stopRequests()
      if (hidden) onChange()
      else cycle()
    },
    showMore() {
      count += MORE
      pump()
    },
    retry(code: string) {
      const d = rows.find(r => r.station.code === code)?.data[mode()]
      if (d) d.status = 'idle'
      pump()
    },
    dispose() {
      dead = true
      stopRequests()
    },
    snapshot(): Snapshot {
      const { shown, without, hasMore } = choose()
      const view = frame(shown)
      const copy = ({ data, ...row }: Row): Shown => ({ ...row, recording: data[mode()] ? { ...data[mode()]! } : null })
      return {
        live, rolling: rolling(), stopped, hidden, origin, now, ...view,
        recent: Date.now() - origin < RECENT,
        shown: shown.map(copy),
        without: without.map(copy),
        hasMore,
      }
    },
  }
}
