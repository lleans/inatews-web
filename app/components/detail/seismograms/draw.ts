/* One trace on a canvas. Each pixel column shows the lowest and highest sample inside it, so
   short spikes survive however long the window is. */

import type { Trace } from '~/lib/seismo/signal'

/** A dashed line at an instant. Only labelled ones are our estimate of P or S. */
export interface Mark { t: number, label: string, dash: number[] }
export interface Plot { segments: Trace[], rate: number, from: number, to: number, marks: Mark[] }

/** Colours come from the CSS tokens. The vertical scale is the trace's own largest swing in view. */
export function drawTrace(canvas: HTMLCanvasElement, { segments, rate, from, to, marks }: Plot) {
  const ratio = window.devicePixelRatio || 1
  const width = Math.round(canvas.clientWidth * ratio)
  const height = Math.round(canvas.clientHeight * ratio)
  const g = canvas.getContext('2d')
  if (!g || !width || !height) return
  canvas.width = width
  canvas.height = height
  const style = getComputedStyle(canvas)
  const colour = (name: string) => style.getPropertyValue(name).trim()
  const x = (t: number) => ((t - from) / (to - from)) * width
  const mid = height / 2

  g.fillStyle = colour('--border')
  g.fillRect(0, Math.round(mid), width, Math.max(1, Math.round(ratio)))

  let peak = 0
  const ranges = segments.map(({ start, samples }) => {
    const first = Math.max(0, Math.ceil(((from - start) / 1000) * rate))
    const last = Math.min(samples.length, Math.floor(((to - start) / 1000) * rate) + 1)
    for (let i = first; i < last; i += 1) peak = Math.max(peak, Math.abs(samples[i]!))
    return [first, last] as const
  })
  const y = (v: number) => mid - (v / (peak || 1)) * (mid - 2 * ratio)

  g.fillStyle = style.color
  segments.forEach(({ start, samples }, n) => {
    const [first, last] = ranges[n]!
    let column = -1
    let low = 0
    let high = 0
    let previous: number | null = null
    const flush = () => {
      if (column < 0) return
      const top = y(high)
      g.fillRect(column, top, 1, Math.max(1, y(low) - top))
    }
    for (let i = first; i < last; i += 1) {
      const c = Math.floor(x(start + (i / rate) * 1000))
      const v = samples[i]!
      if (c !== column) {
        flush()
        column = c
        // Include the previous sample so neighbouring columns join up.
        low = previous === null ? v : Math.min(v, previous)
        high = previous === null ? v : Math.max(v, previous)
      } else if (v < low) low = v
      else if (v > high) high = v
      previous = v
    }
    flush()
  })

  g.font = `${11 * ratio}px ${style.fontFamily}`
  g.textBaseline = 'top'
  const line = Math.max(1, Math.round(ratio))
  let letters = ''
  for (const mark of marks) {
    const at = Math.round(x(mark.t))
    if (at < 0 || at > width) continue
    g.setLineDash(mark.dash.map(d => d * ratio))
    g.beginPath()
    g.moveTo(at + 0.5, 0)
    g.lineTo(at + 0.5, height)
    // an edge in the background colour keeps the line readable across a dense trace
    for (const [ink, thick] of [['--card', 3 * line], ['--muted-foreground', line]] as const) {
      g.strokeStyle = colour(ink)
      g.lineWidth = thick
      g.stroke()
    }
    if (!mark.label) continue
    letters += mark.label
    const w = g.measureText(letters).width + 6 * ratio
    const right = at + 2 * ratio + w
    // near the quake S follows P within seconds: no room for a letter between the lines, so both stand after the second
    const next = marks.find(m => m.label && m.t > mark.t)
    if (next && right > x(next.t) && x(next.t) <= width) {
      letters += ' '
      continue
    }
    const left = right > width ? at - w - 2 * ratio : at + 2 * ratio
    g.fillStyle = colour('--card')
    g.fillRect(left, 0, w, 14 * ratio)
    g.fillStyle = colour('--muted-foreground')
    g.fillText(letters, left + 3 * ratio, 2 * ratio)
    letters = ''
  }
}
