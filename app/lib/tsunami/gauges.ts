/* Which tide gauge's recording a tsunami is shown with, and its readings, from IOC's Sea Level Monitoring. */

import type { OpenGauge, TsunamiEvent, TsunamiGauge } from '~/types/api'
import { haversine, type LatLon } from '~/lib/geo'
import { gaugeKey } from './events'
import { seaLevel, type IocRow, type Reading } from './seaLevel'
import { gaugeName } from './words'

const nearest = (place: LatLon, open: OpenGauge[] = []) => open.map(gauge => ({ gauge, km: haversine(place, gauge) })).sort((a, b) => a.km - b.km)[0]

/** The open gauge that is the one BMKG quotes: at most 3 km from it, as its positions are rounded to about 1 km. */
export function openGaugeAt(place: LatLon, open?: OpenGauge[]): OpenGauge | null {
  const best = nearest(place, open)
  return best && best.km <= 3 ? best.gauge : null
}

/** The recording to show, and where it was made. */
export interface Recording extends LatLon {
  gauge: OpenGauge
  /** Tells it apart on the map: the key of BMKG's gauge, when it is one of those. */
  key: string
  own: boolean
  name: string
  /** From the earthquake. */
  km: number
}

/** The chosen gauge's recording; else that of the highest gauge that has one; else the nearest one there is. */
export function recordingOf(event: TsunamiEvent, gauges: TsunamiGauge[], chosen: TsunamiGauge | null): Recording | null {
  for (const g of [chosen, ...gauges]) {
    const open = g && openGaugeAt(g, event.openGauges)
    if (open) return { gauge: open, key: gaugeKey(g), own: true, name: gaugeName(g.name), lat: g.lat, lon: g.lon, km: haversine(event, g) }
  }
  const best = nearest(event, event.openGauges)
  return best ? { ...best, key: `IOC ${best.gauge.code}`, own: false, name: best.gauge.name, lat: best.gauge.lat, lon: best.gauge.lon } : null
}

const HOUR = 3600e3
/** Hours before the earthquake that are fetched, to know the tide, and the hours after it that are shown. */
const LEAD = 8
const SPAN = 10
const BASE = 'https://www.ioc-sealevelmonitoring.org/service.php'

const kept = new Map<string, { at: number, readings: Promise<Reading[]> }>()

/** Of two sensors the first counts, unless it sent less than half as much as the other: some send only now and then. */
async function fetchLevel({ code, sensors }: OpenGauge, from: number, to: number, raw: boolean): Promise<Reading[]> {
  const time = (at: number) => new Date(at).toISOString().slice(0, 16)
  const query = new URLSearchParams({ query: 'data', format: 'json', code, timestart: time(from), timestop: time(to) })
  const two = sensors.slice(0, 2)
  for (const sensor of two) query.append('includesensors[]', sensor)
  const res = await fetch(`${BASE}?${query}`, { signal: AbortSignal.timeout(20e3) })
  if (!res.ok) throw new Error(`IOC answered ${res.status}`)
  const rows = await res.json() as IocRow[]
  const [first = [], second = []] = Array.isArray(rows) ? two.map(sensor => rows.filter(r => r.sensor === sensor)) : []
  return seaLevel(2 * first.length < second.length ? second : first, raw)
}

/** The sea level around an earthquake, tide removed; [] when the gauge was silent. Kept for the visit, or for a
    minute while the event goes on. `raw`: as the gauge sent it, for a warning in force. Rejects when IOC does not answer; asking again tries again. */
export function loadLevel(gauge: OpenGauge, quakeAt: number, raw: boolean, now = Date.now()): Promise<Reading[]> {
  const key = `${gauge.code} ${quakeAt} ${raw}`
  const end = quakeAt + SPAN * HOUR
  const known = kept.get(key)
  if (known && (known.at > end || now - known.at < 60e3)) return known.readings
  const readings = fetchLevel(gauge, quakeAt - LEAD * HOUR, Math.min(end, now), raw)
  kept.set(key, { at: now, readings })
  readings.catch(() => kept.delete(key))
  return readings
}
