/* Geometry of the Updates tab's chart, and how its revisions line up with the track on the map. */

import { haversine, type LatLon } from './geo'
import { placeOf, type RevisionPoint } from './revisions'

const TICKS = [0.5, 1, 2, 3, 5, 10, 20, 30, 60, 120, 180, 360, 720, 1440, 2880, 5760, 10080]
const tickLabel = (m: number) => (m < 60 ? `${m} min` : m < 1440 ? `${m / 60} h` : `${m / 1440} d`)

/** Log time, so the first minutes get more room. Ticks closer than 38 px are left out. */
export function timeScale(times: number[], from: number, to: number) {
  const lo = Math.min(...times) / 1.15
  const max = Math.max(...times)
  const hi = TICKS.find(v => v >= Math.max(max * 1.05, 10)) ?? max * 1.1
  const x = (t: number) => from + (Math.log(t / lo) / Math.log(hi / lo)) * (to - from)
  const ticks: { x: number, label: string }[] = []
  for (const t of TICKS) {
    if (t >= lo && t <= hi && x(t) - (ticks.at(-1)?.x ?? -Infinity) >= 38) ticks.push({ x: x(t), label: tickLabel(t) })
  }
  return { x, ticks }
}

export interface Axis { min: number, max: number, ticks: number[] }

/** Magnitude axis: a little air around the values, ticks every 0.2 or 0.5. */
export function magAxis(values: number[]): Axis {
  const min = Math.floor((Math.min(...values) - 0.1) * 5) / 5
  const max = Math.ceil((Math.max(...values) + 0.15) * 5) / 5
  const step = max - min > 1.6 ? 0.5 : 0.2
  const ticks: number[] = []
  for (let v = Math.ceil(min / step - 1e-6) * step; v <= max + 1e-6; v += step) ticks.push(Number(v.toFixed(1)))
  return { min, max, ticks }
}

/** An axis from zero to a round number above the largest value. */
export function fromZero(values: number[]): Axis {
  const largest = Math.max(...values, 1)
  const half = 10 ** Math.floor(Math.log10(largest)) / 2
  const max = Math.ceil((largest * 1.15) / half) * half
  return { min: 0, max, ticks: [0, max] }
}

/** The revision nearest to x; on a tie (marks on top of each other) the later one. */
export const nearest = (xs: number[], x: number) =>
  xs.reduce((best, v, i) => (Math.abs(v - x) <= Math.abs(xs[best]! - x) ? i : best), 0)

export interface Mark { i: number, x: number, y: number, manual: boolean }

export type Series = 'mag' | 'depth' | 'phases'

export interface ChartLayout {
  /** Where each revision sits, by index; a chart without a value for it has no mark there. */
  xs: number[]
  xTicks: { x: number, labelX: number, label: string }[]
  yTicks: { y: number, label: string }[]
  /** An estimate holds until the next one. `dashed` are the jumps between ways of measuring. */
  solid: string
  dashed: string
  marks: Mark[]
  /** Names of the ways of measuring, where they change. */
  types: { x: number, y: number, text: string }[]
  /** BMKG's published magnitude, on the magnitude chart. */
  publishedY: number | null
}

export const CHART = { left: 34, right: 10, top: 14, height: 190, tickY: 226, total: 232 }

/** Names at the marks where the way of measuring changes, skipping any that would overlap. */
function typeLabels(points: RevisionPoint[], marks: Mark[], width: number) {
  const { top, height } = CHART
  const out: (ChartLayout['types'][number] & { w: number })[] = []
  let type: string | null = null
  for (const { i, x, y } of marks) {
    const text = points[i]!.magType
    if (!text || text === type) continue
    type = text
    const w = text.length * 6.7 + 4
    const left = Math.min(Math.max(x - 2, CHART.left), width - CHART.right - w)
    const open = [y - 9, y + 18, y - 23, y + 32].filter(at => at >= top + 9 && at <= top + height
      && !out.some(b => left < b.x + b.w && b.x < left + w && Math.abs(at - b.y) < 12))
    // better not to sit on a mark either
    const free = open.find(at => !marks.some(m => m.x > left - 4 && m.x < left + w + 4 && m.y > at - 13 && m.y < at + 6)) ?? open[0]
    if (free !== undefined) out.push({ x: left, y: free, w, text })
  }
  return out.map(({ x, y, text }) => ({ x, y, text }))
}

/** Everything the chart of one series draws at this width. `published` is BMKG's current magnitude. */
export function chartLayout(points: RevisionPoint[], series: Series, published: number, width: number): ChartLayout {
  const { left, right, top, height } = CHART
  const time = timeScale(points.map(p => p.t), left + 6, width - right - 6)
  const xs = points.map(p => time.x(p.t))
  const values = points.map(p => p[series]).filter(v => v !== null)
  const axis = series === 'mag' ? magAxis([...values, published]) : fromZero(values)
  const y = (v: number) => {
    const share = (v - axis.min) / (axis.max - axis.min)
    return series === 'depth' ? top + share * height : top + height - share * height // deeper is lower
  }

  const marks: Mark[] = []
  let solid = ''
  let dashed = ''
  points.forEach((p, i) => {
    const v = p[series]
    if (v === null) return
    const mark = { i, x: xs[i]!, y: y(v), manual: p.manual }
    const prev = marks.at(-1)
    if (prev) {
      solid += `M${prev.x} ${prev.y}H${mark.x}`
      const jump = `M${mark.x} ${prev.y}V${mark.y}`
      if (series === 'mag' && p.magType !== points[prev.i]!.magType) dashed += jump
      else solid += jump
    }
    marks.push(mark)
  })

  // the last name is pulled inside the edge; whatever it then runs into gives way
  const xTicks = time.ticks.map(t => ({ ...t, labelX: Math.min(t.x, width - right - 16) }))
    .filter((t, i, all) => i === all.length - 1 || Math.min(all[i + 1]!.x, width - right - 16) - t.labelX >= 48)

  return {
    xs, xTicks, solid, dashed, marks,
    yTicks: axis.ticks.map(v => ({ y: y(v), label: series === 'mag' ? v.toFixed(1) : String(v) })),
    types: series === 'mag' ? typeLabels(points, marks, width) : [],
    publishedY: series === 'mag' ? y(published) : null,
  }
}

/* ----- the track on the map ----- */

/** The revisions that have a position, and which of them stands for revision i (the latest one up to then). */
export function trackOf(points: RevisionPoint[]) {
  const located: (LatLon & { i: number })[] = points.flatMap((p, i) => {
    const at = placeOf(p)
    return at ? [{ ...at, i }] : []
  })
  return {
    located,
    indexOf: (i: number) => (located.length ? Math.max(0, located.filter(l => l.i <= i).length - 1) : null),
  }
}

/** The farthest the location got from where it started, in km. */
export const wandered = (path: LatLon[]) => Math.max(0, ...path.map(p => haversine(path[0]!, p)))
