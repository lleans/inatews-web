/* What the Overview tab reads out of BMKG's alerts. */

import type { Alert, QuakeDetail } from '~/types/api'
import { fromTown } from '~/lib/places'
import { warningState, type WarningState } from '~/lib/tsunami/state'

export interface Nearby { km: number, direction: string, place: string }

/** The named place BMKG measures from, "… 87 km Barat Daya Tanggamus", or null when it names none. */
export function nearby({ quake, alerts }: QuakeDetail): Nearby | null {
  const hits = [...alerts.map(a => a.area), quake.place].map(fromTown).filter(h => h !== null)
  const hit = hits.find(h => h.ground) ?? hits[0]
  return hit ? { km: hit.km, direction: hit.direction, place: hit.town } : null
}

export type TsunamiState =
  | { kind: WarningState, headline: string }
  | { kind: 'clear', quote: string }
  | { kind: 'silent', quote: string | null } // there is an alert, but it does not say
  | { kind: 'no-alert' }

const NO_TSUNAMI = /tidak\s+berpotensi\s+tsunami/i

/** What BMKG says about a tsunami. Never our own reading of the danger. */
export function tsunamiState({ quake, alerts }: QuakeDetail, now: number): TsunamiState {
  const warning = warningState(quake, now)
  if (warning) return { kind: warning, headline: quake.tsunami!.headline }
  if (!alerts.length) return { kind: 'no-alert' }
  const clear = alerts.find(a => a.potential && NO_TSUNAMI.test(a.potential))
  if (clear) return { kind: 'clear', quote: clear.potential! }
  return { kind: 'silent', quote: alerts.find(a => a.potential)?.potential ?? null }
}

/* The stock sentences BMKG uses; anything else is shown only as published. */
const KNOWN: [RegExp, string][] = [[/hati-hati terhadap gempa\s?bumi susulan/i, 'Watch out for aftershocks.']]

/** What BMKG asks people to do, with our translation where the sentence is a known one. */
export function instructions(alerts: Alert[]): { text: string, english: string | null }[] {
  const lines = alerts.find(a => a.instructions.length)?.instructions ?? []
  return lines.map(text => ({ text, english: KNOWN.find(([known]) => known.test(text))?.[1] ?? null }))
}
