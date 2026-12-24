/* Every tsunami event BMKG's messages tell of. Loaded by the Tsunami pages only, and again when BMKG
   changes a tsunami message or the live connection comes back. */

import type { Quake, TsunamiEvent, TsunamiList } from '~/types/api'
import { computed, onScopeDispose, readonly, shallowRef, watch } from 'vue'
import { useMinute } from '~/composables/useNow'
import { useQuakes } from '~/composables/useQuakes'
import { api, ApiFailure } from '~/lib/api'
import { backoff } from '~/lib/liveConnection'
import { hasId } from '~/lib/quakeList'
import { eventState, warningState } from '~/lib/tsunami/state'

const list = shallowRef<TsunamiList | null>(null)
const failure = shallowRef<ApiFailure | null>(null)

export function useTsunamis() {
  const { onQuake, state, find: findQuake } = useQuakes()
  const gone = new AbortController()
  let again: ReturnType<typeof setTimeout> | undefined
  let failures = 0

  async function load() {
    clearTimeout(again)
    try {
      list.value = await api.tsunamis(gone.signal)
      failure.value = null
      failures = 0
    } catch (e) {
      if (gone.signal.aborted) return
      failure.value = e instanceof ApiFailure ? e : new ApiFailure('server', String(e))
      again = setTimeout(load, backoff(failures++))
    }
  }

  load()
  const { off } = onQuake(({ message }) => {
    if (message.changed.includes('tsunami') || (message.kind === 'new' && message.quake.tsunami)) load()
  })
  watch(state, (now, before) => { if (now === 'live' && before !== 'live') load() })
  onScopeDispose(() => {
    off()
    clearTimeout(again)
    gone.abort()
  })
  const minute = useMinute()
  // an event that did not change stays the same object, so the minute redraws nothing
  const events = computed(() => list.value?.events.map((e) => {
    const now = eventState(e, minute.value)
    return now === e.state ? e : { ...e, state: now }
  }) ?? null)
  return {
    events,
    failure: readonly(failure),
    retry: load,
    /** By any message's id, or else any id of its quake. So links made earlier keep working, also one with the id of a
        felt alert, or from before BMKG gave the quake its own. */
    find: (id: string) => {
      const ids = (e: TsunamiEvent) => [e.id, e.quakeId, ...e.messages.map(m => m.wibId)]
      const quake = findQuake(id)
      return events.value?.find(e => ids(e).includes(id))
        ?? events.value?.find(e => quake && ids(e).some(own => own && hasId(quake, own)))
        ?? null
    },
  }
}

/** The quake BMKG is warning about now, read from the live list: the menu needs no request of its own. What tells about
    one quake gives it as `own`: its own warning comes first, and that of another is told rather than "no message". */
export function useActiveWarning(own: () => Quake | null = () => null) {
  const { quakes } = useQuakes()
  const minute = useMinute()
  return computed<Quake | null>(() => [own(), ...quakes.value].find(q => q && warningState(q, minute.value) === 'active') ?? null)
}
