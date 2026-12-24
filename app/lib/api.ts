import type { ApiError, Arrivals, QuakeDetail, QuakeList, StationHistory, StationList, TsunamiList } from '~/types/api'
import { MONTH_MAG } from './quakeList'

/** From the environment variable API_URL, when the site is built (nuxt.config.ts). */
export const API_BASE: string = import.meta.env.API_URL || 'http://127.0.0.1:8787'
export const LIVE_URL = `${API_BASE.replace('http', 'ws')}/v1/live`

/** What went wrong, in terms a page can act on. */
export class ApiFailure extends Error {
  constructor(readonly kind: 'not-found' | 'unreachable' | 'server', message: string) {
    super(message)
  }
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const limit = AbortSignal.timeout(30e3)
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { signal: signal ? AbortSignal.any([signal, limit]) : limit })
  } catch (e) {
    if (signal?.aborted) throw e
    throw new ApiFailure('unreachable', 'The earthquake service did not answer.')
  }
  if (res.ok) return await res.json() as T
  const body = await res.json().catch(() => null) as ApiError | null
  const missing = res.status === 404 || body?.error.code === 'bad_id' // no quake can have such an id
  throw new ApiFailure(missing ? 'not-found' : 'server', body?.error.message ?? `The earthquake service answered ${res.status}.`)
}

export const api = {
  quakes: (signal?: AbortSignal) => get<QuakeList>('/v1/quakes', signal),
  /** 30 days: every size, or only those BMKG itself lists for that long. */
  month: (everySize: boolean) => get<QuakeList>(`/v1/quakes?hours=720${everySize ? '' : `&minMag=${MONTH_MAG}`}`),
  quake: (id: string, signal?: AbortSignal) => get<QuakeDetail>(`/v1/quakes/${encodeURIComponent(id)}`, signal),
  arrivals: (id: string, signal?: AbortSignal) => get<Arrivals>(`/v1/quakes/${encodeURIComponent(id)}/arrivals`, signal),
  /** Asked for once and shared, so nothing cancels it. */
  stationHistory: () => get<StationHistory>('/v1/station-history'),
  tsunamis: (signal?: AbortSignal) => get<TsunamiList>('/v1/tsunamis', signal),
  stations: (signal?: AbortSignal) => get<StationList>('/v1/stations', signal),
}
