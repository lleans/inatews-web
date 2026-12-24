/* Whether BMKG's tsunami warning for a quake is in force. The one rule for the menu, the list and the pages. */

import type { Quake, TsunamiEvent } from '~/types/api'

export type WarningState = 'active' | 'ended' | 'unknown'
export const NOT_CLOSED = 'Not closed by BMKG'
const DAY = 24 * 3600e3

/** Null without a tsunami message. As in the API, a warning that nobody closed counts for a day; after that we do
    not know (`unknown`): no red, and never "ended". */
export function warningState({ tsunami, time }: Pick<Quake, 'tsunami' | 'time'>, now: number): WarningState | null {
  if (!tsunami) return null
  if (tsunami.ended) return 'ended'
  return openSince(time, now)
}
const openSince = (time: string, now: number): WarningState => (now - Date.parse(time) < DAY ? 'active' : 'unknown')

/** The same for an event, whose newest message counts. The API says it with every answer; a page that stays open for
    a day goes on by itself. */
export function eventState({ state, messages, time }: Pick<TsunamiEvent, 'state' | 'messages' | 'time'>, now: number): WarningState {
  return state === 'active' ? openSince(messages[0]?.sentAt ?? time, now) : state
}

/** With the heights of many gauges BMKG's message is a page long, 1,035 letters in July 2025. Then only its start shows. */
export const isLong = (headline: string) => headline.length > 300

/** BMKG's first message can take a few minutes, so silence means little at first. */
export const isEarly = ({ time }: Pick<Quake, 'time'>, now: number) => now - Date.parse(time) < 10 * 60e3
