/* How far the P and S waves have spread, from the IASP91 travel times: our estimate. */

import { travelTimes } from './seismo/travelTimes'

const STEP = 20 // km between table points
const FARTHEST = 5000

/** Seconds after the quake until the S wave has crossed all of Indonesia; the rings stop then. */
export const WAVE_SECONDS = 600

/** Returns radius(seconds) for one source depth: km along the ground, 0 before the waves surface. */
export function wavefront(depth: number | null) {
  const distances = Array.from({ length: FARTHEST / STEP + 1 }, (_, i) => i * STEP)
  const times = distances.map(km => travelTimes(km, depth))

  const reach = (wave: 'p' | 's', seconds: number) => {
    const i = times.findIndex(t => t[wave] > seconds)
    if (i === 0) return 0
    if (i < 0) return FARTHEST
    const [before, after] = [times[i - 1]![wave], times[i]![wave]]
    return distances[i - 1]! + STEP * ((seconds - before) / (after - before))
  }
  return (seconds: number) => ({ p: reach('p', seconds), s: reach('s', seconds) })
}
