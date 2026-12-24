/* The line through a gauge's readings. It passes through every reading and never rises above or falls below
   its two neighbours, so the peaks are the gauge's own. A short silence is bridged by a curve of its own. */

import type { Reading } from './seaLevel'

/** Longest silence that is bridged. Hiding known stretches and rebuilding them stays within 1 to 10 cm up to here
    where the waves are long, as at Lembar and Bitung. */
const BRIDGE = 16 * 60e3
/** The bridge stays between the highest and lowest reading of this long before and after it. */
const AROUND = 30 * 60e3

export interface Curve {
  /** From one reading to the next, as Bézier curves: time and level of both handles and the end. */
  start: Reading
  bends: { a: Reading, b: Reading, end: Reading }[]
}

/** How fast the level changes at each reading of an unbroken run (Steffen's rule: no overshoot). */
function slopes(run: Reading[]): number[] {
  const n = run.length
  if (n < 2) return [0]
  const step = run.slice(1).map((r, i) => r.at - run[i]!.at)
  const rise = run.slice(1).map((r, i) => (r.level - run[i]!.level) / step[i]!)
  const inner = rise.slice(1).map((after, i) => {
    const before = rise[i]!
    const mean = (before * step[i + 1]! + after * step[i]!) / (step[i]! + step[i + 1]!)
    return (Math.sign(before) + Math.sign(after)) * Math.min(Math.abs(before), Math.abs(after), Math.abs(mean) / 2)
  })
  const first = inner.length ? (3 * rise[0]! - inner[0]!) / 2 : rise[0]!
  const last = inner.length ? (3 * rise.at(-1)! - inner.at(-1)!) / 2 : rise.at(-1)!
  const calm = (slope: number, near: number) => (slope * near <= 0 ? 0 : Math.sign(near) * Math.min(Math.abs(slope), 3 * Math.abs(near)))
  return [calm(first, rise[0]!), ...inner, calm(last, rise.at(-1)!)]
}

const bend = (from: Reading, to: Reading, out: number, into: number, reach: number) => ({
  a: { at: from.at + reach, level: from.level + out * reach },
  b: { at: to.at - reach, level: to.level - into * reach },
  end: to,
})

/** `solid`: one curve for every unbroken run. `bridges`: one for every short silence between two of them. */
export function curves(runs: Reading[][]): { solid: Curve[], bridges: Curve[] } {
  const slope = runs.map(slopes)
  const all = runs.flat()
  const bridges = runs.slice(1).flatMap((next, r) => {
    const [before, after] = [slope[r]!, slope[r + 1]!]
    const [from, to] = [runs[r]!.at(-1)!, next[0]!]
    if (to.at - from.at > BRIDGE) return []
    const near = all.filter(p => p.at >= from.at - AROUND && p.at <= to.at + AROUND).map(p => p.level)
    const [low, high] = [Math.min(...near), Math.max(...near)]
    const room = (level: number, move: number) => (move > 0 ? high - level : level - low) / Math.abs(move)
    // The bridge leaves in the direction of the line beside it, so there is no corner. Shorter handles keep it within
    // bounds, as a Bézier curve never leaves the shape of its handles. A line that ends at the bound ends level.
    let reach = (to.at - from.at) / 3
    if (room(from.level, before.at(-1)!) < reach / 10) before[before.length - 1] = 0
    if (room(to.level, -after[0]!) < reach / 10) after[0] = 0
    for (const [level, move] of [[from.level, before.at(-1)!], [to.level, -after[0]!]] as const) if (move) reach = Math.min(reach, room(level, move))
    return [{ start: from, bends: [bend(from, to, before.at(-1)!, after[0]!, reach)] }]
  })
  const solid = runs.map((run, r) => ({
    start: run[0]!,
    bends: run.slice(1).map((end, i) => bend(run[i]!, end, slope[r]![i]!, slope[r]![i + 1]!, (end.at - run[i]!.at) / 3)),
  })).filter(c => c.bends.length)
  return { solid, bridges }
}
