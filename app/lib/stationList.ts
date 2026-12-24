/* The Stations tab's words, groups and map pins, from the rows of arrivals.ts. */

import type { Arrivals } from '~/types/api'
import type { StationPin } from '~/composables/useMapOverlay'
import type { StationRow } from './arrivals'
import { wibClock, wibSeconds } from './format'
import { mmiLabel, mmiTone } from './shaking'

const NEAREST = 10

/** BMKG places these 110 to 210 km from the town they are named after: Probolinggo, Cigeulis and Kasiguncu. Found by
    comparing all 692 stations with GeoNames, 2026-12-23. The right places are not published. Distances and estimated
    times from there are wrong, so none of them can be the first station or a nearest one. */
export const MISPLACED = new Set(['RTJN', 'CGJI', 'PTSN'])
export const MISPLACED_NOTE = 'BMKG’s position looks wrong'

/** Stations with a measurement, and the nearest of those without; BMKG's hundreds of others are left out. */
export const stationGroups = (rows: StationRow[]) => ({
  measured: rows.filter(r => r.measured),
  expected: rows.filter(r => !r.measured && !MISPLACED.has(r.code)).slice(0, NEAREST),
})

const earliest = (rows: StationRow[]) => rows.filter(r => !MISPLACED.has(r.code)).reduce<StationRow | undefined>((a, b) => (a && a.p <= b.p ? a : b), undefined)
/** Our estimates are good to about this many ms. */
const TIE = 3000

export const firstRecorded = (rows: StationRow[]) => earliest(rows.filter(r => r.pSeen))

/** The station the first wave reached first, by recorded and estimated times together. A recorded one wins a near tie. */
export function firstStation(rows: StationRow[]): StationRow | undefined {
  const first = earliest(rows)
  const recorded = firstRecorded(rows)
  return first && recorded && recorded.p - first.p <= TIE ? recorded : first
}

/** BMKG writes the province after the name, with or without a comma: "Soei Nusa Tenggara Timur", "Manna Bengkulu". */
export const shortName = ({ name }: { name: string }) =>
  name.split(',')[0]!.replace(/\s+(Nusa Teng\w+|Sulawesi|Jawa|Kalimantan|Sumatera|Maluku|Papua|Lombok|NT[BT])\b.*$|(?<!^(Bandar|Kota))\s+(Aceh|Riau|Jambi|Bengkulu|Lampung|Banten|Bali|Gorontalo)$/i, '')

export const formatKm = (km: number) => `${Math.round(km).toLocaleString('en-US')} km`

/** How long after the quake: "+27 s", "+2:05 min". */
export function after(ms: number, origin: number): string {
  const s = Math.max(0, Math.round((ms - origin) / 1000))
  return s < 60 ? `+${s} s` : `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`
}

/** The words on the line between a station and the quake: "160 km, +25 s", with ≈ for our estimate. */
export const reach = (km: number, seconds: number, seen: boolean) => `${formatKm(km)}, ${seen ? '' : '≈ '}${after(seconds * 1000, 0)}`

export type GfzState = Arrivals['state'] | 'loading'

/** Why there are no recorded times. `young`: GFZ may still add this quake, and we keep asking. */
export function arrivalNote(state: GfzState, young: boolean): string {
  if (state === 'loading') return 'Looking for recorded times…'
  if (state === 'error') return `Recorded times did not load.${young ? ' Trying again.' : ''}`
  if (state === 'none') return young ? 'No recorded times yet.' : 'No recorded times.'
  if (state === 'skipped') return 'Too small for recorded times.'
  return ''
}

/** "Saumlaki · 24 s", or "Saumlaki · ≈ 24 s" for our estimate. */
const firstLabel = (r: StationRow, origin: number) => `${shortName(r)} · ${r.pSeen ? '' : '≈ '}${after(r.p, origin).slice(1)}`

export const stationPins = (rows: StationRow[], origin: number, first?: StationRow): StationPin[] => rows.map(r => ({
  code: r.code, lat: r.lat, lon: r.lon, title: `${shortName(r)} (${r.code})`,
  detail: r.mmi ? `MMI ${mmiLabel(r.mmi)} here`
    : r.pSeen ? `First wave recorded ${wibSeconds(r.p)} WIB` : `First wave about ${wibClock(r.p)} WIB, our estimate`,
  reach: reach(r.km, (r.p - origin) / 1000, r.pSeen),
  recorded: r.measured,
  tone: mmiTone(r.mmi ?? 0),
  ...(r.code === first?.code && { first: { label: firstLabel(r, origin), recorded: r.pSeen } }),
}))

/** For a computed: hands back the old value while nothing in it changed, so the map keeps the reader's view. */
export const keepIfSame = <T>(next: T, old: T | undefined): T => (old !== undefined && JSON.stringify(old) === JSON.stringify(next) ? old : next)
