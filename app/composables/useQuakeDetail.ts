/* Everything BMKG has published about one earthquake, kept up to date while the page is open. */

import type { QuakeDetail } from '~/types/api'
import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import { api, ApiFailure } from '~/lib/api'
import { hasId } from '~/lib/quakeList'
import { useQuakes } from './useQuakes'

/** Shown at once when the reader comes back, then checked again. */
const seen = new Map<string, QuakeDetail>()

/** `id` is a bmgId or a wibId, straight from the address. */
export function useQuakeDetail(id: string) {
  const { find, onQuake, state } = useQuakes()
  const fetched = shallowRef<QuakeDetail | null>(seen.get(id) ?? null)
  const failure = shallowRef<ApiFailure | null>(null)
  let request: AbortController | null = null
  let again: ReturnType<typeof setTimeout> | undefined
  let tries = 0

  async function load() {
    request?.abort()
    clearTimeout(again)
    const mine = request = new AbortController()
    try {
      fetched.value = await api.quake(id, mine.signal)
      seen.set(id, fetched.value)
      failure.value = null
      // some of BMKG's files did not arrive: ask again, less and less often
      tries = fetched.value.incomplete ? tries + 1 : 0
      if (tries) again = setTimeout(load, Math.min(60e3, 5e3 * 2 ** (tries - 1)))
    } catch (e) {
      if (mine.signal.aborted) return
      failure.value = e instanceof ApiFailure ? e : new ApiFailure('server', String(e))
      if (failure.value.kind !== 'not-found') return
      // BMKG has withdrawn it: what we held must not go on as if it were real
      fetched.value = null
      seen.delete(id)
    }
  }

  /** The live list hears about a revision first. */
  const quake = computed(() => {
    const [live, own] = [find(id), fetched.value?.quake]
    return live && own ? (live.updatedAt > own.updatedAt ? live : own) : live ?? own ?? null
  })
  const detail = computed<QuakeDetail | null>(() => fetched.value && { ...fetched.value, quake: quake.value! })

  load()
  const { off } = onQuake(({ message }) => { if (hasId(message.quake, id)) load() })
  // gone from the list: withdrawn, or only too old for it, which the service knows. Or back in it.
  watch(() => Boolean(find(id)), (listed) => { if (!listed || failure.value) load() })
  watch(state, (now) => { if (now === 'live' && failure.value) load() })
  onScopeDispose(() => {
    off()
    clearTimeout(again)
    request?.abort()
  })
  return { quake, detail, failure, retry: load }
}
