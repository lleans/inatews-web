/* A tide gauge's own readings with the tide taken out, so that the tsunami is what remains.
   The tide is fitted as the slow swings it is made of: half a day, a day and, in shallow water, a quarter
   of a day. A tsunami swings every 10 to 60 minutes, which none of these can follow. */

/** One line of IOC's answer, UTC. */
export interface IocRow { slevel: number, stime: string, sensor: string }
export interface Reading { at: number, level: number }

const MINUTE = 60e3
/** Hours a full swing takes: M2, K1 and M4. */
const TIDES = [12.42, 23.93, 6.21]
/** A longer silence than this is a gap: there is no reading to show in it. */
export const GAP = 5 * MINUTE

const readings = (rows: IocRow[]): Reading[] => rows.filter(r => Number.isFinite(r.slevel))
  .map(r => ({ at: Date.parse(`${r.stime.replace(' ', 'T')}Z`), level: r.slevel }))
  .sort((a, b) => a.at - b.at)

const median = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1]!

/** Drops single readings far off their neighbours: nothing has checked this data. How far is too far depends on
    how much the sea itself was moving, so the top of a steep wave stays. */
export function withoutSpikes(all: Reading[]): Reading[] {
  const moves = all.map((r, i) => (i && r.at - all[i - 1]!.at <= GAP ? Math.abs(r.level - all[i - 1]!.level) : 0))
  return all.filter((r, i) => {
    const near = all.slice(Math.max(0, i - 2), i + 3).filter(n => Math.abs(n.at - r.at) <= GAP).map(n => n.level)
    if (near.length < 3) return true
    return Math.abs(r.level - median(near)) <= Math.max(0.15, 5 * median(moves.slice(Math.max(0, i - 10), i + 11)))
  })
}

/* A radar gauge that something stands under for some minutes reads a level of its own: Talengen jumped 1.5 m up and
   back a dozen times on 22 December 2026. The steepest real wave we have rose 0.6 m from one minute to the next, and
   it had been moving before. So: a leap out of a calm sea, and one back to the same level. */
const LEAP = 0.8
const LEAP_LASTS = 15 * MINUTE

/** Drops the readings between a leap and the leap back. */
export function withoutLeaps(all: Reading[]): Reading[] {
  const kept: Reading[] = []
  for (let i = 0; i < all.length; i++) {
    const last = kept.at(-1)
    const r = all[i]!
    const leap = last ? r.level - last.level : 0
    if (last && Math.abs(leap) >= LEAP && r.at - last.at <= GAP) {
      const usual = median(kept.slice(-11).map((k, j, near) => (j ? Math.abs(k.level - near[j - 1]!.level) : 0)))
      const back = all.findIndex((b, k) => k > i && Math.abs(b.level - last.level) <= 0.3)
      const sudden = back > 0 && Math.abs(all[Math.max(i, back - 2)]!.level - all[back]!.level) >= LEAP
      // a wave goes on rising after its first minute, whatever stands under the sensor does not
      const level = sudden && all.slice(i, back).every(b => Math.abs(b.level - r.level) <= 0.4 * Math.abs(leap))
      if (Math.abs(leap) >= 8 * usual && level && all[back]!.at - r.at <= LEAP_LASTS) {
        i = back - 1
        continue
      }
    }
    kept.push(r)
  }
  return kept
}

/** Solves a small set of linear equations in place (Gauss, with pivoting). */
function solve(rows: number[][]): number[] {
  const n = rows.length
  for (let c = 0; c < n; c++) {
    let best = c
    for (let r = c + 1; r < n; r++) if (Math.abs(rows[r]![c]!) > Math.abs(rows[best]![c]!)) best = r
    ;[rows[c], rows[best]] = [rows[best]!, rows[c]!]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = rows[r]![c]! / rows[c]![c]!
      for (let k = c; k <= n; k++) rows[r]![k]! -= f * rows[c]![k]!
    }
  }
  return rows.map((row, i) => row[n]! / row[i]!)
}

/** The readings minus the fitted tide, metres above or below it. */
export function withoutTide(all: Reading[]): Reading[] {
  if (all.length < 120) return []
  const start = all[0]!.at
  const terms = (at: number) => [1, ...TIDES.flatMap((hours) => {
    const angle = ((at - start) / 3600e3 / hours) * 2 * Math.PI
    return [Math.cos(angle), Math.sin(angle)]
  })]
  const n = 1 + 2 * TIDES.length
  const sums = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0))
  for (const { at, level } of all) {
    const t = terms(at)
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) sums[r]![c]! += t[r]! * t[c]!
      sums[r]![n]! += t[r]! * level
    }
  }
  for (let i = 0; i < n; i++) sums[i]![i]! += 1e-3 * all.length / n // half a day cannot tell a day's swing from a slope: keep the terms small
  const weights = solve(sums)
  return all.map(({ at, level }) => ({ at, level: level - terms(at).reduce((sum, t, i) => sum + t * weights[i]!, 0) }))
}

/** Unbroken runs of readings. */
export function runs(all: Reading[]): Reading[][] {
  const out: Reading[][] = []
  for (const r of all) {
    const run = out.at(-1)
    if (run && r.at - run.at(-1)!.at <= GAP) run.push(r)
    else out.push([r])
  }
  return out
}

/** `raw`: nothing is dropped. While a warning is in force no rule of ours may hide a reading. */
export const seaLevel = (rows: IocRow[], raw: boolean) => withoutTide(raw ? readings(rows) : withoutSpikes(withoutLeaps(readings(rows))))

/** The level at a moment, or null where the gauge was silent. */
export function levelAt(all: Reading[], at: number): number | null {
  const i = all.findIndex(r => r.at >= at)
  if (i < 0) return null
  const after = all[i]!
  const before = all[i - 1]
  if (after.at === at || !before) return after.at === at ? after.level : null
  if (after.at - before.at > GAP) return null
  return before.level + ((at - before.at) / (after.at - before.at)) * (after.level - before.level)
}
