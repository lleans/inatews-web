/* The water's own colours: three steps of one calm blue, lowest first, for BMKG's three classes. Checked for
   colour blindness against the amber of the depth steps and the grey of the faults, on both maps. */

import type { TsunamiZone } from '~/types/api'

export const WATER = {
  light: ['#62a4dc', '#1470c0', '#0b3563'],
  dark: ['#17548c', '#2f8fe6', '#c4e4ff'],
} as const

/** For a style attribute; follows the page's theme. */
export const waterFill = (step: 0 | 1 | 2) => `light-dark(${WATER.light[step]}, ${WATER.dark[step]})`

export const CLASSES = ['under 0.5 m', '0.5 to 3 m', 'over 3 m'] as const
export const LEVELS: Record<TsunamiZone['level'], { step: 0 | 1 | 2, name: string }> = {
  awas: { step: 2, name: 'Awas' },
  siaga: { step: 1, name: 'Siaga' },
  waspada: { step: 0, name: 'Waspada' },
}
