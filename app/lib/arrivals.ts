/* Which stations caught the earthquake, and when.

   BMKG publishes how many wave readings it used, never from which stations or at what time. So:
   - recorded times: GFZ (GEOFON), which publishes picks for stations it runs together with BMKG
   - recorded shaking: BMKG's reviewed station list, when there is one
   - everything else: our estimate from BMKG's location and the IASP91 travel times */

import type { Arrivals, Quake, Station, StationShaking } from '~/types/api'
import { haversine } from './geo'
import { travelTimes } from './seismo/travelTimes'
import { peakGal } from './shaking'

/** p and s are clock times in ms; pSeen and sSeen say whether they were recorded or are our estimate. */
export interface StationRow extends Station {
  km: number
  p: number, pSeen: boolean
  s: number, sSeen: boolean
  mmi: number | null, gal: number | null
  /** Something was recorded here: a wave arrival or shaking. */
  measured: boolean
}

/** Every station, nearest first. */
export function stationRows(quake: Quake, stations: Station[], picks: Arrivals['picks'], shaking: StationShaking[]): StationRow[] {
  const origin = Date.parse(quake.time)
  const picked = new Map(picks.map(p => [p.code, p]))
  const shaken = new Map(shaking.map(s => [s.code, s]))
  const all = new Map(stations.map(s => [s.code, s]))
  for (const { code, name, lat, lon } of shaking) {
    // the reviewed list has fuller names, but its coordinates only matter for stations not listed elsewhere
    const known = all.get(code)
    all.set(code, { code, name: name || known?.name || code, lat: known?.lat ?? lat, lon: known?.lon ?? lon })
  }
  return [...all.values()].map((station) => {
    const km = haversine(quake, station)
    const travel = travelTimes(km, quake.depth)
    const pick = picked.get(station.code)
    const felt = shaken.get(station.code)
    return {
      ...station,
      km,
      p: pick?.p ? Date.parse(pick.p) : origin + travel.p * 1000, pSeen: Boolean(pick?.p),
      s: pick?.s ? Date.parse(pick.s) : origin + travel.s * 1000, sSeen: Boolean(pick?.s),
      mmi: felt?.mmi ?? null,
      gal: felt ? peakGal(felt) : null,
      measured: Boolean(felt || pick?.p || pick?.s),
    }
  }).sort((a, b) => a.km - b.km)
}
