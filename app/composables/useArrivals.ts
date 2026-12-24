/* What just happened, for the parts of the page that react to it. */

import type { Quake } from '~/types/api'
import { createEventHook } from '@vueuse/core'
import { ref, shallowRef } from 'vue'
import { formatMag } from '~/lib/format'
import { useQuakes } from './useQuakes'

/** How long a quake counts as just arrived, or just revised. */
const FRESH = 60e3
/** BMKG sometimes adds an old quake to its list. That is not news. */
const NEWS = 30 * 60e3

/** The newest quake that arrived while the page is open; null once it is no longer news. */
const newcomer = shallowRef<Quake | null>(null)
/** Runs once for each of them; a revision does not count. */
const announced = createEventHook<Quake>()
/** Quake id to what BMKG just changed, in words. */
const revised = ref<Record<string, string>>({})

function describeChange(quake: Quake, before: Quake): string | null {
  if (quake.mag !== before.mag) return `BMKG revised it from M${formatMag(before.mag)} to M${formatMag(quake.mag)}`
  if (quake.depth !== before.depth && quake.depth !== null && before.depth !== null && Math.abs(quake.depth - before.depth) >= 5) return `BMKG moved the depth from ${Math.round(before.depth)} to ${Math.round(quake.depth)} km`
  if (quake.reviewed && !before.reviewed) return 'BMKG has now reviewed it'
  return null
}

/** Call once, from app.vue. */
export function startArrivals() {
  useQuakes().onQuake(({ message: { kind, quake }, before }) => {
    if (kind === 'new' && Date.now() - Date.parse(quake.time) < NEWS) {
      newcomer.value = quake
      announced.trigger(quake)
      setTimeout(() => { if (newcomer.value?.id === quake.id) newcomer.value = null }, FRESH)
      return
    }
    if (newcomer.value && before && newcomer.value.id === before.id) newcomer.value = quake
    const change = before && describeChange(quake, before)
    if (!change) return
    revised.value = { ...revised.value, [quake.id]: change }
    setTimeout(() => {
      const { [quake.id]: gone, ...rest } = revised.value
      if (gone === change) revised.value = rest
    }, FRESH)
  })
}

export const useArrivals = () => ({ newcomer, revised, onNew: announced.on })
