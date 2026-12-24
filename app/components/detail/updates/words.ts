/* The Updates tab's words. */

import { formatMag } from '~/lib/format'
import { formatMinutes, type RevisionPoint } from '~/lib/revisions'
import type { Series } from '~/lib/revisionChart'

const VALUE: Record<Series, (p: RevisionPoint) => string> = {
  mag: p => (p.mag === null ? 'No magnitude' : `M${formatMag(p.mag)} ${p.magType ?? ''}`.trim()),
  depth: p => (p.depth === null ? 'No depth' : `${Math.round(p.depth)} km deep`),
  phases: p => (p.phases === null ? 'No count' : `${p.phases} readings`),
}
const checkedBy = (p: RevisionPoint) => (p.manual ? 'checked by an analyst' : 'automatic')

/** The value of one calculation and when it was made. */
export const readout = (p: RevisionPoint, series: Series) => `${VALUE[series](p)} · ${formatMinutes(p.t)}`

/** The lines of the note beside a point of the track. */
export const noteLines = (p: RevisionPoint) => [
  `${formatMinutes(p.t)} after the quake`,
  [p.mag !== null && VALUE.mag(p), p.depth !== null && VALUE.depth(p)].filter(Boolean).join(' · '),
  checkedBy(p),
].filter(Boolean)
