/* Records turned into what is drawn and judged. */

import { assemble } from '~/lib/seismo/miniseed'
import { prepare, type Band, type Trace } from '~/lib/seismo/signal'
import type { Records } from '~/lib/seismo/waveforms'

export interface Processed { rate: number, filtered: Trace[], shown: Trace[], end: number }

const done = new WeakMap<Records, { tag: string, value: Processed }>()

/** `records` must not be empty. Kept until the records, the band or the raw switch change. */
export function processTrace(records: Records, band: Band, raw: boolean): Processed {
  const tag = `${band.lo}-${band.hi}-${raw}`
  const known = done.get(records)
  if (known?.tag === tag) return known.value
  const channel = assemble(records).sort((a, b) => b.segments.length - a.segments.length)[0]!
  const filtered = prepare(channel.segments, channel.rate, band)
  const value = {
    rate: channel.rate,
    filtered,
    shown: raw ? prepare(channel.segments, channel.rate, null) : filtered,
    end: Math.max(...channel.segments.map(g => g.start + (g.samples.length / channel.rate) * 1000)),
  }
  done.set(records, { tag, value })
  return value
}
