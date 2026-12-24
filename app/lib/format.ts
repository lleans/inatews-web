/* Times and measurements in words. Times are WIB (UTC+7), as BMKG publishes them. */

const WIB = 7 * 3600e3
const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' })

const wib = (time: string | number) => new Date(new Date(time).getTime() + WIB)

/** 14:06 */
export const wibClock = (time: string | number) => wib(time).toISOString().slice(11, 16)
/** 14:06:48 */
export const wibSeconds = (time: string | number) => wib(time).toISOString().slice(11, 19)
/** 8 Dec 2026 */
export const wibDate = (time: string | number) => `${SHORT_DAY.format(wib(time))} ${wib(time).getUTCFullYear()}`
/** 18 Dec, 14:06 WIB. An old one has its year: without it, a date is read as the last such day. */
export function wibShort(time: string | number, now = Date.now()) {
  const old = now - new Date(time).getTime() > 300 * 86400e3
  return `${old ? wibDate(time) : SHORT_DAY.format(wib(time))}, ${wibClock(time)} WIB`
}

/** 45 seconds ago, 12 minutes ago, 5 days ago */
export function since(time: string, now: number): string {
  let s = Math.max(0, Math.round((now - Date.parse(time)) / 1000))
  // past the seconds, in steps of ten like the list, so that two ages on one page change together
  if (s >= 90) s = Math.max(90, (Math.floor(now / 10e3) * 10e3 - Date.parse(time)) / 1000)
  const [n, unit] = s < 90 ? [s, 'second'] : s < 5400 ? [Math.round(s / 60), 'minute'] : s < 172800 ? [Math.round(s / 3600), 'hour'] : [Math.round(s / 86400), 'day']
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`
}

/** For the narrow header: 12 minutes ago, 14:06, and from a day on 18 Dec, 14:06 WIB */
export const sinceShort = (time: string, now: number) => (now - Date.parse(time) < 24 * 3600e3 ? `${since(time, now)}, ${wibClock(time)}` : wibShort(time, now))

/** Magnitudes are read to one decimal, halves up: 5.35 is M5.4 wherever it is shown. */
export const round1 = (v: number) => Math.round(v * 10 + 1e-9) / 10
export const formatMag = (mag: number | null) => (mag === null ? '?' : round1(mag).toFixed(1))
export const formatDepth = (depth: number | null) => (depth === null ? 'depth unknown' : `${Math.round(depth)} km deep`)

export function magWord(mag: number | null): string {
  if (mag === null) return 'Strength unknown'
  if (mag >= 7) return 'Major'
  if (mag >= 6) return 'Strong'
  if (mag >= 5) return 'Moderate'
  if (mag >= 4) return 'Light'
  return 'Minor'
}
