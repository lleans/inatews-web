/* What one tsunami event says at each of BMKG's messages. */

import type { TsunamiEvent, TsunamiGauge, TsunamiMessage, TsunamiZone } from '~/types/api'
import { NOT_CLOSED } from './state'

export interface Step {
  message: TsunamiMessage
  /** The closing message. */
  closing: boolean
  /** The warned coasts and the measurements known by then. A closing message lifts the first and repeats neither. */
  zones: TsunamiZone[]
  gauges: TsunamiGauge[]
}

/** What an event that is not in force wears. Without a closing message we do not know that it is over. */
export const stateTag = ({ state }: TsunamiEvent) => ({ active: null, ended: 'Past event', unknown: NOT_CLOSED })[state]

const isClosing = (message: TsunamiMessage) => /^PD-4/.test(message.stage)

/** Oldest first. BMKG does not repeat every gauge, so a step has all that were listed up to it, highest first: each as
    the newest of these messages has it, also when that is lower. */
export function stepsOf(event: TsunamiEvent): Step[] {
  let gauges: TsunamiGauge[] = []
  let zones: TsunamiZone[] = []
  return event.messages.toReversed().map((message) => {
    const closing = isClosing(message)
    const known = new Map<string, TsunamiGauge>()
    for (const g of [...message.gauges, ...gauges]) if (!known.has(gaugeKey(g))) known.set(gaugeKey(g), g)
    gauges = [...known.values()].toSorted((a, b) => b.height - a.height)
    zones = closing ? [] : message.zones.length ? message.zones : zones
    return { message, closing, zones, gauges }
  })
}

/** The step to open with: the newest that still says where the warning was. */
export function openingStep(steps: Step[]): number {
  const told = steps.findLastIndex(s => !s.closing)
  return told < 0 ? steps.length - 1 : told
}

export function stepWords({ message, closing, gauges }: Step, first: boolean): string {
  if (closing) return 'Warning ended'
  if (message.gauges.length) return `Seen at ${gauges.length} gauge${gauges.length === 1 ? '' : 's'}`
  return first && message.stage.startsWith('PD-1') ? 'First warning' : 'Warning updated'
}

/** Every gauge of the event, highest first. */
export const gaugesOf = (steps: Step[]): TsunamiGauge[] => steps.at(-1)?.gauges ?? []

/** Tells gauges apart within one event. Not by the place: BMKG may correct that. */
export const gaugeKey = (g: TsunamiGauge) => g.name

/** One warning can hold an entry for several parts of a district. */
export function byLevel(zones: TsunamiZone[]) {
  return (['awas', 'siaga', 'waspada'] as const).map(level => ({ level, zones: zones.filter(z => z.level === level) })).filter(g => g.zones.length)
}
