/* Records turned into what is drawn and judged. */

import { assemble, type Segment } from '~/lib/seismo/miniseed'
import { prepare, type Band, type Trace } from '~/lib/seismo/signal'
import type { Records } from '~/lib/seismo/waveforms'

export interface Processed { rate: number, filtered: Trace[], shown: Trace[], end: number, /** Recorded around a level far from zero. */ offset: boolean }

const done = new WeakMap<Records, { tag: string, value: Processed }>()

/** Some instruments drift millions of counts away from zero, much more than the shaking moves them. */
function isOffset({ samples }: Segment, filtered: Trace[]): boolean {
  let sum = 0
  for (const v of samples) sum += v
  let peak = 0
  for (const g of filtered) for (const v of g.samples) peak = Math.max(peak, Math.abs(v))
  return Math.abs(sum / samples.length) > 10 * peak
}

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
    offset: isOffset(channel.segments[0]!, filtered),
  }
  done.set(records, { tag, value })
  return value
}
