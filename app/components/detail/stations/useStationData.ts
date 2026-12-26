/* BMKG's station list, and GFZ's recorded times, which can take several seconds. */

import type { Arrivals, Quake, Station } from '~/types/api'
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { GFZ, nameSources } from '~/composables/useSources'
import { api } from '~/lib/api'

/** GFZ may still add a quake this recent. */
const YOUNG = 3600e3
const RETRY = 60e3

/** `id` is the one in the address: the API is sure to know it, which it may not for the quake's other ids. */
export function useStationData(id: string, quake: () => Quake) {
  const stations = shallowRef<Station[] | null>(null)
  const failed = ref(false)
  /** null while the first answer is on its way. */
  const arrivals = shallowRef<Arrivals | null>(null)
  const young = ref(false)
  nameSources(() => (arrivals.value?.picks.length ? [GFZ] : []))
  const leaving = new AbortController()
  let request: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  async function load() {
    stations.value = null
    failed.value = false
    try {
      stations.value = (await api.stations(leaving.signal)).stations
    } catch (e) {
      if (leaving.signal.aborted) return
      console.warn('station list', e)
      failed.value = true
      stations.value = []
    }
  }
  load()

  async function ask() {
    clearTimeout(timer)
    request?.abort()
    const mine = request = new AbortController()
    let answer: Arrivals
    try {
      answer = await api.arrivals(id, mine.signal)
    } catch (e) {
      if (mine.signal.aborted) return
      console.warn('arrivals', e)
      answer = { state: 'error', gfzId: null, picks: [] }
    }
    arrivals.value = answer
    young.value = Date.now() - Date.parse(quake().time) < YOUNG
    if (young.value && (answer.state === 'none' || answer.state === 'error')) timer = setTimeout(ask, RETRY)
  }
  // a revised magnitude or time can change what GFZ has for it
  watch(computed(() => `${quake().time} ${quake().mag}`), ask, { immediate: true })

  onScopeDispose(() => {
    clearTimeout(timer)
    request?.abort()
    leaving.abort()
  })
  return { stations, failed, retry: load, arrivals, young }
}
