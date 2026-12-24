/* Station pins: a diamond, so they never look like an earthquake. Filled when something was
   recorded there, hollow when the time is only our estimate. */

import type { MmiTone } from '~/lib/shaking'
import type { Theme } from './style'

const COLOUR: Record<Theme, Record<MmiTone, string>> = {
  light: { hot: '#d02a1e', warm: '#863e02', low: '#18181b', none: '#52525b' },
  dark: { hot: '#ff6257', warm: '#ffcb70', low: '#fafafa', none: '#a1a1aa' },
}
const SIZE = 28 // drawn at twice the size it is shown

export const stationIcon = (tone: MmiTone, recorded: boolean) => `station-${tone}-${recorded ? 'full' : 'open'}`

/** The picture for a name such as "station-warm-full-dark", or null when it is not one of ours. */
export function drawStationIcon(name: string): ImageData | null {
  const [, tone, fill, theme] = /^station-(\w+)-(full|open)-(light|dark)$/.exec(name) ?? []
  if (!tone || !theme) return null
  const canvas = new OffscreenCanvas(SIZE, SIZE)
  const g = canvas.getContext('2d')!
  const colour = COLOUR[theme as Theme][tone as MmiTone]
  const reach = fill === 'full' ? 11 : 8
  g.translate(SIZE / 2, SIZE / 2)
  g.beginPath()
  g.moveTo(0, -reach)
  g.lineTo(reach, 0)
  g.lineTo(0, reach)
  g.lineTo(-reach, 0)
  g.closePath()
  g.fillStyle = fill === 'full' ? colour : theme === 'dark' ? '#0b0b0c' : '#ffffff'
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = fill === 'full' ? (theme === 'dark' ? '#0b0b0c' : '#ffffff') : colour
  g.stroke()
  return g.getImageData(0, 0, SIZE, SIZE)
}
