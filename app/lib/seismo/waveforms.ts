/* Public recordings, straight from EarthScope (BMKG's own need an account). */

import type { Seismograph } from '~/types/api'
import { readRecords } from './miniseed'
import type { Band } from './signal'

export type Records = ReturnType<typeof readRecords>

const SERVICE = 'https://service.earthscope.org/fdsnws/dataselect/1/query'
const PICTURE = 'https://service.earthscope.org/irisws/timeseriesplot/1/query'
const AT_ONCE = 3
const TIMEOUT = 45e3
/** The service answers 503 at once when it is busy, often more than half of the time; it is asked again after these pauses. */
const PAUSES = [1e3, 2e3, 4e3, 8e3]
/** Data older than this will not change any more. */
export const SETTLED = 600e3

export const recordEnd = (r: Records[number]) => r.start + (r.samples.length / r.rate) * 1000

// shared by every visit to the tab, to be gentle with the service
let running = 0
const waiting: (() => void)[] = []
const cache = new Map<string, Records>() // settled windows only

async function limited<T>(signal: AbortSignal, task: () => Promise<T>): Promise<T> {
  while (running >= AT_ONCE) await new Promise<void>(resolve => waiting.push(resolve))
  if (signal.aborted) {
    waiting.shift()?.()
    throw signal.reason
  }
  running += 1
  try {
    return await task()
  } finally {
    running -= 1
    waiting.shift()?.()
  }
}

const stamp = (ms: number) => new Date(ms).toISOString().slice(0, 19)
const about = ({ code, location }: Seismograph, from: number, to: number) =>
  `net=${code.replace('.', '&sta=')}&loc=${location || '--'}&cha=BHZ&starttime=${stamp(from)}&endtime=${stamp(to)}`

/** The address of the same recording as a picture drawn by EarthScope, with the same kind of filter; `band` null is none.
    Documented at https://service.earthscope.org/irisws/timeseriesplot/1/ */
export const pictureOf = (station: Seismograph, from: number, to: number, band: Band | null) =>
  `${PICTURE}?${about(station, from, to)}&demean=true${band ? `&bp=${band.lo}-${band.hi}` : ''}`

/** A dead instrument goes on sending: a flat line, with 17 different values or fewer among the first 2,400. A quiet one has
    54 or more among the first 200 already (228 recordings, 2026-12-26). */
function isFlat(records: Records): boolean {
  const first = records.flatMap(r => [...r.samples]).slice(0, 2400)
  return first.length >= 200 && new Set(first).size < 30
}

/** miniSEED records for one station and time range; [] when there are none, or only a flat line. Errors are in plain words. */
export function fetchRecords(station: Seismograph, from: number, to: number, signal: AbortSignal): Promise<Records> {
  const url = `${SERVICE}?${about(station, from, to)}&nodata=404`
  const known = cache.get(url)
  if (known) return Promise.resolve(known)
  return limited(signal, async () => {
    const timeout = AbortSignal.timeout(TIMEOUT)
    let records: Records = []
    try {
      const either = AbortSignal.any([signal, timeout])
      let res = await fetch(url, { signal: either })
      for (const pause of PAUSES) {
        if (res.status !== 503) break
        await new Promise((resolve) => {
          setTimeout(resolve, pause * (1 + Math.random()))
          either.addEventListener('abort', resolve) // others are waiting for this place
        })
        either.throwIfAborted()
        res = await fetch(url, { signal: either })
      }
      if (res.status !== 404 && res.status !== 204) {
        if (!res.ok) throw new Error(`the data service answered ${res.status}`)
        records = readRecords(await res.arrayBuffer())
        if (isFlat(records)) records = []
      }
    } catch (e) {
      if (signal.aborted) throw e
      if (timeout.aborted) throw new Error(`the data service took more than ${TIMEOUT / 1000} s`, { cause: e })
      if (e instanceof TypeError) throw new Error('the data service could not be reached', { cause: e })
      throw e
    }
    if (to < Date.now() - SETTLED) cache.set(url, records)
    return records
  })
}
