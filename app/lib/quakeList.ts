import type { Quake } from '~/types/api'

export const hasId = (quake: Quake, id: string) => quake.id === id || quake.bmgId === id || quake.wibIds.includes(id)

/** The same earthquake, even when its id has just changed from an alert id to BMKG's inner one. */
export const sameQuake = (a: Quake, b: Quake) => hasId(a, b.id) || b.wibIds.some(id => a.wibIds.includes(id))

/** The list with one quake added or replaced, newest first. */
export function withQuake(list: Quake[], quake: Quake): Quake[] {
  const next = list.filter(q => !sameQuake(q, quake))
  const at = next.findIndex(q => q.time <= quake.time)
  next.splice(at < 0 ? next.length : at, 0, quake)
  return next
}

/** What `next` tells that `shown` did not: new quakes and new or changed tsunami messages, oldest first, so that
    the newest has the last word. */
export function news(shown: Quake[], next: Quake[]): { quake: Quake, before: Quake | null }[] {
  return [...next].reverse().flatMap((quake) => {
    const before = shown.find(q => sameQuake(q, quake)) ?? null
    const told = before && JSON.stringify(before.tsunami) === JSON.stringify(quake.tsunami)
    return told ? [] : [{ quake, before }]
  })
}

/** BMKG lists smaller earthquakes for 7 days only. */
export const MONTH_MAG = 4.5

/** 30 days: the live list as far as it goes, then the older ones, at one lower limit unless every size is wanted. */
export function withMonth(live: Quake[], month: Quake[], everySize = false): Quake[] {
  const fits = (q: Quake) => everySize || (q.mag ?? 0) >= MONTH_MAG
  const recent = live.filter(fits)
  const known = new Set(recent.flatMap(q => [q.id, ...q.wibIds]))
  const start = live.at(-1)?.time
  return [...recent, ...month.filter(q => fits(q) && (!start || q.time < start) && ![q.id, ...q.wibIds].some(id => known.has(id)))]
}

/** BMKG also lists strong earthquakes elsewhere in the world. */
export const isFar = (q: Quake) => q.lat < -20 || q.lat > 20 || q.lon < 85 || q.lon > 155

/** The quake to lead with. Small ones arrive every few minutes, so for two hours a strong, felt or
    tsunami quake keeps the top spot: that is the one people come to look up. */
export function headline(quakes: Quake[], now: number): { quake: Quake, notable: boolean } | null {
  const notable = quakes.find(q => now - Date.parse(q.time) < 2 * 3600e3 && ((q.mag ?? 0) >= 5 || q.felt || q.tsunami))
  const quake = notable ?? quakes[0]
  return quake ? { quake, notable: Boolean(notable) } : null
}
