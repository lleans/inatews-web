/* How strongly one station has shaken before, from BMKG's reviewed station lists. */

import type { HistoryQuake, HistoryReading, StationHistory } from '~/types/api'
import { mmiLabel } from './shaking'

/** The station a link asks for, or null when it is not a station code: the page puts it in a heading, and anyone can
    write a link. */
export const stationCode = (query: unknown): string | null => (typeof query === 'string' && /^[A-Z0-9]{1,5}$/.test(query) ? query : null)

export interface PastShaking extends Omit<HistoryReading, 'quake'> { quake: HistoryQuake }
/** Newest first; empty when nothing was published for this station. */
export const pastShaking = (history: StationHistory, code: string): PastShaking[] =>
  history.stations[code]?.readings.map(r => ({ ...r, quake: history.quakes[r.quake]! })) ?? []

const most = (values: (number | null)[]) => values.reduce<number | null>((a, b) => (b === null || (a !== null && a >= b) ? a : b), null)
export const strongestMmi = (past: PastShaking[]) => most(past.map(p => p.mmi))
export const strongestGal = (past: PastShaking[]) => most(past.map(p => p.pga))

export const countQuakes = (n: number) => `${n} quake${n === 1 ? '' : 's'}`

/** "Strongest VI, 6 quakes". Level I is not felt, and says so. */
export function summary(past: PastShaking[]): string {
  const mmi = strongestMmi(past)
  return [mmi !== null && `Strongest ${mmiLabel(mmi)}${mmi === 1 ? ' (not felt)' : ''}`, countQuakes(past.length)].filter(Boolean).join(', ')
}

/** What the readings are drawn from. */
export const basis = ({ quakes }: StationHistory) =>
  `From ${countQuakes(quakes.length)} since ${quakes.at(-1)?.time.slice(0, 4)}`
