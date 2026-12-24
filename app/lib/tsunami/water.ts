/* The water's own colours: three steps of one calm blue, lowest first, for BMKG's three classes. Checked for
   colour blindness against the amber of the depth steps and the grey of the faults, on both maps. */

import type { TsunamiZone } from '~/types/api'

export const WATER = {
  light: ['#62a4dc', '#1470c0', '#0b3563'],
  dark: ['#17548c', '#2f8fe6', '#c4e4ff'],
} as const

/** How the sea is painted within each class, as [colour, opacity] at its lower and its upper limit. BMKG's colours slide
    from yellow over orange to red, so ours do too; they jump only where a class ends, so that nobody has to guess it. */
export const SCALE = {
  light: { faint: [['#62a4dc', 0], ['#62a4dc', 0.42]], low: [['#62a4dc', 0.42], ['#4590d2', 0.66]], middle: [['#1470c0', 0.8], ['#0f4f8e', 0.87]], high: [['#0b3563', 0.92], ['#0b3563', 0.92]] },
  dark: { faint: [['#17548c', 0], ['#17548c', 0.42]], low: [['#17548c', 0.42], ['#1f6fb6', 0.66]], middle: [['#2f8fe6', 0.8], ['#7dbcf5', 0.87]], high: [['#c4e4ff', 0.92], ['#c4e4ff', 0.92]] },
} as const
const CLASS = ['low', 'middle', 'high'] as const
/** The same as a background for the map key; the lowest class from its faintest. */
export function waterScale(step: 0 | 1 | 2): string {
  const at = (theme: 'light' | 'dark', end: 0 | 1) => {
    const [colour, opacity] = SCALE[theme][CLASS[step]][end]
    return `color-mix(in srgb, ${colour} ${Math.round((step || end ? opacity : 0.2) * 100)}%, transparent)`
  }
  return `linear-gradient(90deg, light-dark(${at('light', 0)}, ${at('dark', 0)}), light-dark(${at('light', 1)}, ${at('dark', 1)}))`
}

/** For a style attribute; follows the page's theme. */
export const waterFill = (step: 0 | 1 | 2) => `light-dark(${WATER.light[step]}, ${WATER.dark[step]})`

export const CLASSES = ['under 0.5 m', '0.5 to 3 m', 'over 3 m'] as const
export const LEVELS: Record<TsunamiZone['level'], { step: 0 | 1 | 2, name: string }> = {
  awas: { step: 2, name: 'Awas' },
  siaga: { step: 1, name: 'Siaga' },
  waspada: { step: 0, name: 'Waspada' },
}
