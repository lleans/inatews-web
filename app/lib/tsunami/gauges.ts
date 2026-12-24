/* Tide gauges whose readings anyone may fetch, from IOC's Sea Level Monitoring. A fixed list, made once from
   its station list (23 December 2026): the working gauges in Indonesia and the Pacific ones BMKG has quoted. */

import type { TsunamiGauge } from '~/types/api'
import { haversine, type LatLon } from '~/lib/geo'
import { gaugeKey } from './events'
import { seaLevel, type IocRow, type Reading } from './seaLevel'
import { gaugeName } from './words'

/** `area`: the island or province. */
interface OpenGauge extends LatLon { code: string, name: string, area: string | null, sensor: string }

const gauge = (code: string, name: string, lat: number, lon: number, area: string | null = null, sensor = 'rad'): OpenGauge => ({ code, name, lat, lon, area, sensor })
/** "Harbour" where IOC's list or OpenStreetMap has one at that very place. */
const OPEN_GAUGES: OpenGauge[] = [
  gauge('ambon', 'Ambon', -3.683, 128.183, 'Maluku'), gauge('AMTSI', 'Ampana harbour', -0.847, 121.601, 'Sulawesi'),
  gauge('BANSI', 'Pulau Banyak harbour', 2.295, 97.41, 'Aceh'), gauge('beno', 'Benoa', -8.767, 115.217, 'Bali'),
  gauge('BETSI', 'Beo harbour', 4.23, 126.788, 'Talaud Islands'), gauge('bitu', 'Bitung harbour', 1.439, 125.19, 'Sulawesi'),
  gauge('CIDJI', 'Jayanti', -7.499, 107.387, 'Java'), gauge('cili', 'Cilacap', -7.75, 109, 'Java'),
  gauge('ENGSI', 'Malakoni harbour', -5.346, 102.278, 'Enggano'), gauge('GESJI', 'Gesing', -8.108, 110.468, 'Java'),
  gauge('GRJJI', 'Grajagan harbour', -8.599, 114.226, 'Java'), gauge('KMMSI', 'Kema harbour', 1.358, 125.077, 'Sulawesi'),
  gauge('KUTBI', 'Kedonganan', -8.758, 115.166, 'Bali'), gauge('LAMSI', 'Lamteng', 5.64, 95.159, 'Aceh'),
  gauge('lemba', 'Lembar harbour', -8.731, 116.072, 'Lombok'), gauge('MRTMI', 'Bere-Bere harbour', 2.389, 128.667, 'Morotai'),
  gauge('pada', 'Padang', -0.95, 100.367, 'Sumatra'), gauge('pass', 'Bungus', -1.03, 100.396, 'Sumatra'),
  gauge('PAYJI', 'Payangan', -8.438, 113.581, 'Java'), gauge('PEISI', 'Pei-Pei', -1.779, 99.247, 'Siberut'),
  gauge('prig', 'Prigi', -8.283, 111.733, 'Java', 'prs'), gauge('saba', 'Sabang', 5.833, 95.333, 'Aceh'),
  gauge('saum', 'Saumlaki harbour', -7.983, 131.291, 'Tanimbar Islands'), gauge('sema', 'Semarang harbour', -6.948, 110.42, 'Java', 'prs'),
  gauge('SIMSI', 'Simeulue', 2.585, 95.93, 'Aceh'), gauge('SRMPI', 'Sarmi harbour', -1.858, 138.753, 'Papua'),
  gauge('SUBSI', 'Air Bangis', 0.214, 99.366, 'Sumatra'), gauge('TASJI', 'Baron', -8.131, 110.548, 'Java'),
  gauge('TBSSI', 'Talengen', 3.59, 125.567, 'Sangihe'), gauge('TEDSI', 'Teluk Dalam harbour', 0.563, 97.826, 'Nias'),
  gauge('TLBJI', 'Tanjung Lesung', -6.48, 105.659, 'Java'), gauge('halei', 'Haleiwa', 21.593, -158.103),
  gauge('hanl', 'Hanalei', 22.213, -159.502), gauge('guam', 'Guam', 13.439, 144.654, null, 'wls'),
  gauge('saip', 'Saipan', 15.227, 145.742), gauge('chij', 'Chichijima', 27.09, 142.19),
  gauge('hana', 'Hanasaki', 43.28, 145.57), gauge('kush', 'Kushiro', 42.98, 144.37),
  gauge('nksk', 'Nikolskoe', 55.2, 166.02), gauge('petr', 'Petropavlovsk', 53.01, 158.65),
  gauge('ofun', 'Ofunato', 39.02, 141.75), gauge('lega', 'Legaspi', 13.147, 123.758),
  gauge('lomb', 'Lombrum', -2.042, 147.374, null, 'aqu'),
]

const nearest = (place: LatLon) => OPEN_GAUGES.map(g => ({ gauge: g, km: haversine(place, g) })).sort((a, b) => a.km - b.km)

/** The open gauge that is the one BMKG quotes: at most 3 km from it, as its positions are rounded to about 1 km. */
export function openGaugeAt(place: LatLon): OpenGauge | null {
  const [best] = nearest(place)
  return best!.km <= 3 ? best!.gauge : null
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
export function recordingOf(event: LatLon, gauges: TsunamiGauge[], chosen: TsunamiGauge | null): Recording {
  for (const g of [chosen, ...gauges]) {
    const open = g && openGaugeAt(g)
    if (open) return { gauge: open, key: gaugeKey(g), own: true, name: gaugeName(g.name), lat: g.lat, lon: g.lon, km: haversine(event, g) }
  }
  const { gauge, km } = nearest(event)[0]!
  return { gauge, key: `IOC ${gauge.code}`, own: false, name: [gauge.name, gauge.area].filter(Boolean).join(', '), lat: gauge.lat, lon: gauge.lon, km }
}

const HOUR = 3600e3
/** Hours before the earthquake that are fetched, to know the tide, and the hours after it that are shown. */
const LEAD = 8
const SPAN = 10
const BASE = 'https://www.ioc-sealevelmonitoring.org/service.php'

const kept = new Map<string, { at: number, readings: Promise<Reading[]> }>()

async function fetchLevel({ code, sensor }: OpenGauge, from: number, to: number, raw: boolean): Promise<Reading[]> {
  const time = (at: number) => new Date(at).toISOString().slice(0, 16)
  const query = new URLSearchParams({ 'query': 'data', 'format': 'json', code, 'timestart': time(from), 'timestop': time(to), 'includesensors[]': sensor })
  const res = await fetch(`${BASE}?${query}`, { signal: AbortSignal.timeout(20e3) })
  if (!res.ok) throw new Error(`IOC answered ${res.status}`)
  const rows = await res.json() as IocRow[]
  return seaLevel(Array.isArray(rows) ? rows.filter(r => r.sensor === sensor) : [], raw)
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
