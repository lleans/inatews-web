/* What the tab says, in plain words. */

import type { Verdict } from '~/lib/seismo/signal'

/** Seconds as "45 s" or "2 min 05 s". */
export function span(seconds: number): string {
  const s = Math.round(Math.abs(seconds))
  const text = s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
  return seconds < 0 ? `−${text}` : text
}

export const distance = (km: number) => `${Math.round(km).toLocaleString('en-US')} km`

export function verdictWords(v: Verdict): string {
  if (v.state === 'clear') {
    const times = v.ratio >= 100 ? 'over 100' : v.ratio >= 10 ? Math.round(v.ratio) : v.ratio.toFixed(1)
    return `Clear, ${times}× the noise`
  }
  if (v.state === 'weak') return 'Too weak to see'
  if (v.state === 'waiting') return 'Waves not arrived yet'
  return 'Not enough data'
}

export type State = Verdict['state'] | 'loading' | 'error' | 'none'

/** How many of the stations we could judge show the quake. null while any may still change that. */
export function clearCount(rows: { state: State }[]): { clear: number, of: number } | null {
  if (rows.some(r => r.state === 'loading' || r.state === 'waiting')) return null
  const clear = rows.filter(r => r.state === 'clear').length
  const of = clear + rows.filter(r => r.state === 'weak').length
  return of ? { clear, of } : null
}
