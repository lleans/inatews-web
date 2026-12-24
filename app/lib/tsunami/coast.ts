/* Places a picture of BMKG's without its star, as when the quake is so far away that it lies outside: by the grid of
   degrees, and by which of its pixels are land. */

import type { LatLon } from '~/lib/geo'
import { countDots, EDGE, frameAt, latitude, mercatorDegrees, STEPS, typical, type Frame, type Picture } from './picture'

/** Only wide pictures: in a close-up too little coast tells one place from another. */
const LEAST_STEP = 5
/** Pixels between two that are compared. */
const EVERY = 4
/** How well land must fall on land and sea on sea (1 is perfectly, 0 by chance), and how much worse any other place. */
const [GOOD, AHEAD] = [0.75, 0.15]

/** The even spacing of the dotted lines down the picture, and where the first one is; null without two of them. */
function columnsOf(columns: number[], height: number) {
  const quiet = typical(columns)
  const tried: { gap: number, first: number, score: number }[] = []
  for (let gap = 50; gap <= 130; gap += 0.25) {
    for (let first = 3; first < gap + 3; first += 0.5) {
      let [sum, n] = [0, 0]
      for (let x = first; x < columns.length - 3; x += gap, n++) {
        const p = Math.floor(x)
        sum += Math.max(columns[p - 1]!, columns[p]!, columns[p + 1]!) - quiet
      }
      if (n >= 2) tried.push({ gap, first, score: sum / n })
    }
  }
  const most = Math.max(...tried.map(t => t.score))
  if (!(most / height > 0.1)) return null
  // several fit alike: the middle of those next to the first
  const equal = tried.filter(t => t.score > most * 0.98)
  const near = equal.filter(t => Math.abs(t.gap / equal[0]!.gap - 1) < 0.03 && Math.abs(t.first - equal[0]!.first) < 4)
  const mean = (of: 'gap' | 'first') => near.reduce((sum, t) => sum + t[of], 0) / near.length
  return { gap: mean('gap'), first: mean('first') }
}

/** `land`: whether a place is land, or null where that is not known. */
export function locateByCoast(picture: Picture, land: (place: LatLon) => boolean | null): Frame | null {
  const { width, height, data } = picture
  const { columns, rows } = countDots(picture)
  const across = columnsOf(columns, height)
  if (!across) return null
  const quiet = typical(rows)
  const spots: { x: number, y: number, land: boolean }[] = []
  for (let y = EDGE.top; y < height - EDGE.bottom; y += EVERY) {
    for (let x = EDGE.left; x < width - EDGE.right; x += EVERY) {
      const i = (y * width + x) * 4
      const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!]
      if (Math.min(r, g, b) < 225) spots.push({ x: x + 0.5, y: y + 0.5, land: b - r < 22 }) // the sea is teal, lines are white
    }
  }

  const tried: { frame: Frame, score: number }[] = []
  for (const step of STEPS.filter(s => s >= LEAST_STEP)) {
    const perDegree = across.gap / step
    // the lines across: which latitudes, every `step` degrees, do they fit?
    const strongest = rows.indexOf(Math.max(...rows.slice(EDGE.top, height - EDGE.bottom)), EDGE.top)
    for (let known = -Math.floor(75 / step) * step; known <= 75; known += step) {
      const top = mercatorDegrees(known) + (strongest + 0.5) / perDegree
      let [sum, n] = [0, 0]
      for (let line = Math.ceil(latitude(top - height / perDegree) / step) * step; line <= latitude(top); line += step) {
        const p = Math.floor((top - mercatorDegrees(line)) * perDegree)
        if (p < 3 || p > height - 4) continue
        sum += Math.max(rows[p - 1]!, rows[p]!, rows[p + 1]!) - quiet
        n++
      }
      if (n < 2 || sum / n / width < 0.1) continue
      for (let first = 0; first < 360; first += step) {
        const west = first - across.first / perDegree
        // how land falls on land: the correlation of two yes-or-no maps
        let [both, ours, theirs, all] = [0, 0, 0, 0]
        for (const spot of spots) {
          const there = land({ lat: latitude(top - spot.y / perDegree), lon: west + spot.x / perDegree })
          if (there === null) continue
          all++
          if (there) theirs++
          if (spot.land) ours++
          if (there && spot.land) both++
        }
        if (all < spots.length / 2) continue
        const spread = Math.sqrt(ours * (all - ours) * theirs * (all - theirs))
        tried.push({ frame: frameAt(west, top, perDegree, width, height), score: spread ? (all * both - ours * theirs) / spread : 0 })
      }
    }
  }
  const [best, next] = tried.sort((a, b) => b.score - a.score)
  return best && best.score >= GOOD && (!next || next.score <= best.score - AHEAD) ? best.frame : null
}
