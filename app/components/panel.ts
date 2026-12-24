/* What SidePanel.vue offers to whatever stands inside it. */

import type { ComputedRef, InjectionKey, ShallowRef } from 'vue'

export const BACK: InjectionKey<ComputedRef<string | undefined>> = Symbol('back')
/** On a phone, brings a tall panel back down. Says whether it was tall. */
export const LOWER: InjectionKey<() => boolean> = Symbol('lower')
/** The part of the panel that scrolls. */
export const SCROLLER: InjectionKey<Readonly<ShallowRef<HTMLElement | null>>> = Symbol('scroller')

/** Outlives the panels, so a list can be found again as it was left. */
export const kept = {
  /** The panel that was put up last. Only that one answers to Escape. */
  front: Symbol('none'),
  /** The page about one thing that was open last: its row in the list gets the focus. */
  visited: '',
  /** How far each list was scrolled, by path. */
  scrolled: new Map<string, number>(),
}
