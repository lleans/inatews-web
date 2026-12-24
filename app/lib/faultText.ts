/* The Fault tab's words, what differs between BMKG's two solutions, and the seismic moment. */

import type { Focal, MomentTensor, NodalPlane, QuakeDetail } from '~/types/api'
import { compass, movementKind, rakeKind, type SlipKind } from './fault'

/** `figure` is the one or two words shown large, `meaning` says it plainly, `short` goes under a small picture. */
export const KINDS: Record<SlipKind, { name: string, figure: string, meaning: string, short: string }> = {
  'thrust': { name: 'thrust', figure: 'Thrust', meaning: 'one side pushed up over the other', short: 'Pushed up' },
  'normal': { name: 'normal', figure: 'Normal', meaning: 'one side dropped past the other', short: 'Dropped down' },
  'strike': { name: 'strike-slip', figure: 'Strike-slip', meaning: 'two sides slid past sideways', short: 'Slid sideways' },
  'oblique-thrust': { name: 'oblique, up', figure: 'Oblique', meaning: 'slid sideways, one side also up', short: 'Slid sideways, and up' },
  'oblique-normal': { name: 'oblique, down', figure: 'Oblique', meaning: 'slid sideways, one side also down', short: 'Slid sideways, and down' },
}

export interface Solution {
  from: 'analysis' | 'alert'
  label: string
  planes: [NodalPlane, NodalPlane]
  mw: number | null
  depth: number | null
  stations: number | null
  tensor: MomentTensor | null
  /** N·m, worked out by us: BMKG's files as we get them state none. */
  moment: number | null
}

/** From the six tensor components. */
export function momentFromTensor({ exponent, mrr, mtt, mpp, mrt, mrp, mtp }: MomentTensor): number {
  return Math.sqrt(0.5 * (mrr ** 2 + mtt ** 2 + mpp ** 2 + 2 * (mrt ** 2 + mrp ** 2 + mtp ** 2))) * 10 ** exponent
}

/** The definition of Mw, turned around. */
export const momentFromMw = (mw: number) => 10 ** (1.5 * mw + 9.1)

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹'
export const power = (exponent: number) => `10${exponent < 0 ? '⁻' : ''}${String(Math.abs(exponent)).replace(/\d/g, d => SUPERSCRIPT[Number(d)]!)}`

export function formatMoment(moment: number): string {
  const [mantissa, exponent] = moment.toExponential(1).split('e')
  return `${mantissa} × ${power(Number(exponent))} N·m`
}

const solution = (from: Solution['from'], label: string, file: Focal, tensor: MomentTensor | null): Solution => ({
  from, label, tensor,
  planes: [file.np1, file.np2],
  mw: file.mw,
  depth: file.depth,
  stations: tensor?.stations ?? null,
  moment: (tensor && momentFromTensor(tensor)) || (file.mw === null ? null : momentFromMw(file.mw)),
})

/** What BMKG has published, the analysis file first: its numbers are the ones shown large. */
export function solutions({ focal, tensor }: Pick<QuakeDetail, 'focal' | 'tensor'>): Solution[] {
  return [
    ...(tensor ? [solution('analysis', 'Analysis file', tensor, tensor)] : []),
    ...(focal ? [solution('alert', 'Alert file', focal, null)] : []),
  ]
}

const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)
const samePlane = (a: NodalPlane, b: NodalPlane) => turn(a.strike, b.strike) <= 5 && Math.abs(a.dip - b.dip) <= 5 && turn(a.rake, b.rake) <= 5

export type Difference = 'the fault planes' | 'the magnitude' | 'the depth'

/** What differs between the two files. Empty when they tell the same story. */
export function differences(focal: Focal, tensor: Focal): Difference[] {
  const { np1: a, np2: b } = focal
  const { np1: c, np2: d } = tensor
  const out: Difference[] = []
  if (!((samePlane(a, c) && samePlane(b, d)) || (samePlane(a, d) && samePlane(b, c)))) out.push('the fault planes')
  // the analysis file prints Mw to one decimal
  if (focal.mw !== null && tensor.mw !== null && Math.abs(focal.mw - tensor.mw) > 0.06) out.push('the magnitude')
  if (focal.depth !== null && tensor.depth !== null && Math.abs(focal.depth - tensor.depth) > 2) out.push('the depth')
  return out
}

export const degrees = (angle: number) => `${Math.round(angle)}°`

type Planes = Focal['np1'][]

const apart = (a: NodalPlane, b: NodalPlane) => turn(a.strike, b.strike) + Math.abs(a.dip - b.dip) + turn(a.rake, b.rake)

/** The alert file's two planes in the order that matches the analysis file's. */
export function matched(tensor: Focal, { np1, np2 }: Focal): [NodalPlane, NodalPlane] {
  return apart(tensor.np1, np1) + apart(tensor.np2, np2) <= apart(tensor.np1, np2) + apart(tensor.np2, np1) ? [np1, np2] : [np2, np1]
}

const ANGLES = [['strike', 'fault direction'], ['dip', 'fault tilt'], ['rake', 'slip angle']] as const

/** The one angle that says how the planes differ, or the movement type when that changes. */
function planeDifference(focal: Focal, tensor: Focal): string {
  const [here, there] = [movementKind([tensor.np1, tensor.np2]), movementKind([focal.np1, focal.np2])]
  if (here !== there) return `movement ${KINDS[here].name} vs ${KINDS[there].name}`
  const ours: Planes = [tensor.np1, tensor.np2]
  const theirs: Planes = matched(tensor, focal)
  for (const [key, words] of ANGLES) {
    for (const [i, plane] of ours.entries()) {
      const [a, b] = [plane[key], theirs[i]![key]]
      if (turn(a, b) > 5) return `${words} ${degrees(a)} vs ${degrees(b)}`
    }
  }
  return ''
}

/** One line with both values, analysis file first. Empty when the two files agree. */
export function differenceLine(focal: Focal, tensor: Focal): string {
  const parts = differences(focal, tensor).map((what) => {
    if (what === 'the magnitude') return `Mw ${tensor.mw!.toFixed(1)} vs ${focal.mw!.toFixed(1)}`
    if (what === 'the depth') return `depth ${Math.round(tensor.depth!)} vs ${Math.round(focal.depth!)} km`
    return planeDifference(focal, tensor)
  })
  return parts.length ? `BMKG’s two files differ: ${parts.join(', ')}.` : ''
}

/** Plain description of one candidate plane. */
export function planeWords({ strike, dip, rake }: NodalPlane): string {
  // the line is named by its northern end first
  const line = ['north–south', 'north-east–south-west', 'east–west', 'north-west–south-east'][((Math.round(strike / 45) % 4) + 4) % 4]!
  const tilt = dip >= 80 ? 'is close to vertical' : dip <= 15 ? 'is close to flat' : `tilts down toward the ${compass(strike + 90)}`
  const side = Math.cos((rake * Math.PI) / 180) > 0 ? 'left' : 'right'
  const slip: Record<SlipKind, string> = {
    'thrust': 'the upper side moved up',
    'normal': 'the upper side moved down',
    'strike': `sideways, ${side}-lateral`,
    'oblique-thrust': `up and sideways (${side}-lateral)`,
    'oblique-normal': `down and sideways (${side}-lateral)`,
  }
  return `Runs ${line}, ${tilt}; ${slip[rakeKind(rake)]}.`
}

/** The one line shown when there is no solution. For larger quakes BMKG may still publish one for some days. */
export const noSolution = (mag: number | null, ageMs: number) => `No fault solution from BMKG${(mag ?? 0) >= 4.5 && ageMs < 3 * 86400e3 ? ' yet' : ''}.`
