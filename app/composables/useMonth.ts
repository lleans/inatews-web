/* The earthquakes from before the live list, asked for only once the reader wants 30 days: a short list from
   M4.5 up, or every size our service has kept (BMKG drops small ones after 7 days). */

import type { Quake } from '~/types/api'
import { readonly, ref, shallowRef } from 'vue'
import { api } from '~/lib/api'

/** Only what is older than the live list is used, and that hardly changes. */
const FRESH = 6 * 3600e3

const month = shallowRef<Quake[]>([])
const everySize = ref(false)
/** Since when no size is missing. Known once every size was loaded. */
const allSince = ref<string | null>(null)
const state = ref<'loading' | 'ready' | 'failed'>('loading')
let loadedAt = 0
let loadedAll = false
let asking = false

async function load() {
  const all = everySize.value
  const enough = loadedAt > 0 && (loadedAll || !all)
  if (enough) state.value = 'ready'
  if (asking || (enough && Date.now() - loadedAt < FRESH)) return
  asking = true
  if (!enough) state.value = 'loading'
  try {
    const list = await api.month(all)
    month.value = list.quakes
    if (all) allSince.value = list.allSince
    loadedAll = all
    loadedAt = Date.now()
    state.value = 'ready'
  } catch {
    state.value = enough ? 'ready' : 'failed' // an older copy is still right
  } finally {
    asking = false
  }
  if (everySize.value && !all) await load() // changed while the first was on its way
}

export const useMonth = () => ({
  month: readonly(month) as typeof month, everySize, allSince: readonly(allSince), state: readonly(state), load,
})
