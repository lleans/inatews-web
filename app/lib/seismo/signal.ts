/* What is done to a trace before it is drawn: remove mean and drift, band-pass, and check
   whether anything stands out of the noise. No DOM. */

import type { Segment } from './miniseed'
import { SETTLED } from './waveforms'

export interface Band { lo: number, hi: number }
/** A cleaned segment, ready to draw. */
export interface Trace { start: number, samples: Float64Array }
export type Verdict = { state: 'clear', ratio: number, at: number } | { state: 'weak', ratio: number } | { state: 'waiting' } | { state: 'unknown' }

/** The pass band for one station. Short waves fade with distance; big quakes shake slowly. */
export function chooseBand(mag: number | null, km: number): Band {
  if ((mag ?? 0) >= 6) return { lo: 0.05, hi: 1 }
  if (km <= 500) return { lo: 1, hi: 8 }
  if (km <= 1500) return { lo: 0.5, hi: 4 }
  return { lo: 0.3, hi: 2 }
}

export const bandName = (band: Band | null) => (band ? `${band.lo}–${band.hi} Hz` : 'no filter')

/** Seconds of extra data fetched before the drawn window, so the filter has settled when it starts. */
export const leadSeconds = (band: Band) => Math.max(30, Math.round(5 / band.lo))

/** Subtract the best-fitting straight line. */
function detrend(samples: Segment['samples']): Float64Array {
  const n = samples.length
  const mid = (n - 1) / 2
  let sum = 0
  let cross = 0
  let square = 0
  for (let i = 0; i < n; i += 1) {
    sum += samples[i]!
    cross += (i - mid) * samples[i]!
    square += (i - mid) ** 2
  }
  const mean = sum / n
  const slope = square ? cross / square : 0
  const out = new Float64Array(n)
  for (let i = 0; i < n; i += 1) out[i] = samples[i]! - mean - slope * (i - mid)
  return out
}

/* One second-order section (bilinear transform), run forward in place. */
function biquad(x: Float64Array, rate: number, freq: number, q: number, highpass: boolean) {
  const w = (2 * Math.PI * freq) / rate
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  const b1 = (highpass ? -(1 + cos) : 1 - cos) / a0
  const b0 = Math.abs(b1) / 2
  const a1 = (-2 * cos) / a0
  const a2 = (1 - alpha) / a0
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i += 1) {
    const y = b0 * x[i]! + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2
    x2 = x1; x1 = x[i]!; y2 = y1; y1 = y
    x[i] = y
  }
}

/* The two quality factors that make two sections a 4th-order Butterworth filter. */
const BUTTERWORTH4 = [0.54119610, 1.30656296]

/**
 * 4th-order Butterworth high-pass at lo and low-pass at hi, run forward only, so no energy is
 * smeared to before the real first arrival (it is delayed a little instead).
 */
export function bandpass(x: Float64Array, rate: number, { lo, hi }: Band): Float64Array {
  const top = Math.min(hi, 0.45 * rate)
  for (const q of BUTTERWORTH4) biquad(x, rate, lo, q, true)
  for (const q of BUTTERWORTH4) biquad(x, rate, top, q, false)
  return x
}

/** Segments from the decoder, detrended and (unless band is null) filtered. Gaps stay gaps. */
export function prepare(segments: Segment[], rate: number, band: Band | null): Trace[] {
  return segments.map(({ start, samples }) => {
    const x = detrend(samples)
    if (band) {
      // Fade in over 2 s so the filter does not ring on the first sample.
      const fade = Math.min(Math.round(2 * rate), Math.floor(x.length / 4))
      for (let i = 0; i < fade; i += 1) x[i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade)
      bandpass(x, rate, band)
    }
    return { start, samples: x }
  })
}

/* RMS of 5 s pieces, every 2.5 s, that lie wholly inside [from, to] (ms). */
function pieces(segments: Trace[], rate: number, from: number, to: number) {
  const size = Math.round(5 * rate)
  const hop = Math.round(size / 2)
  const out: { rms: number, t: number }[] = []
  for (const { start, samples } of segments) {
    let i = Math.max(0, Math.ceil(((from - start) / 1000) * rate))
    const last = Math.min(samples.length, Math.floor(((to - start) / 1000) * rate))
    for (; i + size <= last; i += hop) {
      let sum = 0
      for (let k = i; k < i + size; k += 1) sum += samples[k]! * samples[k]!
      out.push({ rms: Math.sqrt(sum / size), t: start + ((i + size / 2) / rate) * 1000 })
    }
  }
  return out
}

/** Ratio at or above which we say the shaking stands out. */
export const CLEAR = 2.5

/**
 * The strongest 5 s around the expected P and S, divided by the loud end (90th percentile) of the
 * 5 s pieces between `from` and just before P. `p` and `s` are arrival instants, `now` is when the data was asked for, in ms.
 * state: 'clear' | 'weak' | 'waiting' (waves or data not here yet) | 'unknown' (nothing to compare)
 */
export function judge(segments: Trace[], rate: number, { from, p, s, now }: { from: number, p: number, s: number, now: number }): Verdict {
  const quiet = pieces(segments, rate, from, p - 3000).map((w) => w.rms).sort((a, b) => a - b)
  const around = [...pieces(segments, rate, p - 3000, p + 30e3), ...pieces(segments, rate, s - 5000, s + 60e3)]
  const reached = segments.length ? Math.max(...segments.map((g) => g.start + (g.samples.length / rate) * 1000)) : 0
  if (quiet.length < 6) return { state: 'unknown' }
  const noise = quiet[Math.floor(0.9 * (quiet.length - 1))]!
  const best = around.reduce<{ rms: number, t: number } | null>((a, b) => (b.rms > (a?.rms ?? -1) ? b : a), null)
  const ratio = best && noise > 0 ? best.rms / noise : 0
  if (best && ratio >= CLEAR) return { state: 'clear', ratio, at: best.t }
  // Not clear yet, and the S wave has not had time to show: too early to say no, for as long as more data may come.
  if (reached < s + 30e3) return { state: now < s + 30e3 + SETTLED ? 'waiting' : 'unknown' }
  if (!around.length) return { state: 'unknown' }
  return { state: 'weak', ratio }
}
