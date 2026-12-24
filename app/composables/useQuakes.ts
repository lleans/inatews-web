/* The live list of earthquakes. One copy for the whole page: started once by app.vue, read anywhere. */

import type { LiveMessage, Quake, SourceStatus } from '~/types/api'
import { createEventHook } from '@vueuse/core'
import { computed, readonly, ref, shallowRef } from 'vue'
import { api, LIVE_URL } from '~/lib/api'
import { backoff, connectLive } from '~/lib/liveConnection'
import { hasId, news, sameQuake, withQuake } from '~/lib/quakeList'

type QuakeMessage = Extract<LiveMessage, { type: 'quake' }>

/** Without a socket for this long, the list is loaded from time to time instead. */
const POLL_AFTER = 30e3
const POLL_EVERY = 60e3
/** So that thousands of pages that lost the socket together do not all ask in the same second. */
const SPREAD = 10e3
/** The first connection may take this long before the page says that there is none. */
const PATIENCE = 10e3

const quakes = shallowRef<Quake[]>([])
/** 'loading' until the first answer; 'failed' only while there is nothing to show. */
const phase = ref<'loading' | 'ready' | 'failed'>('loading')
const connected = ref(false)
/** The first connection is still being made: that is not a lost one. */
const opening = ref(true)
const source = shallowRef<SourceStatus>({ state: 'ok', lastOkAt: null })
/** `before` is what the page showed until now, null for a new quake. */
const arrived = createEventHook<{ message: QuakeMessage, before: Quake | null }>()

let seq = -1 // the last change we hold; -1 before the first list
let fetching = false
let waiting: QuakeMessage[] = [] // came in while the list was on its way
let failures = 0
let retry: ReturnType<typeof setTimeout> | undefined
let helloSeq = -1 // from a hello that came while a list was on its way

/** What a list brings is announced as if it had been pushed: a quake or a warning must be heard also after a sleep, or
    when too much changed at once to be pushed. Each listener decides what is too old. `polled`: there is no socket. */
async function refresh(polled = false) {
  if (fetching) return
  fetching = true
  clearTimeout(retry)
  let found: ReturnType<typeof news> = []
  try {
    const list = await api.quakes()
    if (phase.value === 'ready') found = news(quakes.value, list.quakes)
    quakes.value = list.quakes
    source.value = list.source
    seq = list.seq
    phase.value = 'ready'
    failures = 0
  } catch {
    if (phase.value === 'loading') phase.value = 'failed'
    // a poll needs no retry of its own: the next one is the retry
    if (!polled) retry = setTimeout(refresh, backoff(failures++))
  } finally {
    fetching = false
  }
  for (const { quake, before } of found) {
    const message: QuakeMessage = { type: 'quake', seq, kind: before ? 'update' : 'new', quake, changed: before ? ['tsunami'] : [] }
    arrived.trigger({ message, before })
  }
  const held = waiting
  waiting = []
  const greeted = helloSeq
  helloSeq = -1
  if (phase.value !== 'ready') return
  held.filter(m => m.seq > seq).forEach(receive)
  // the list was from before that hello
  if (greeted > seq) refresh()
}

function receive(message: QuakeMessage) {
  if (fetching) {
    waiting.push(message)
    return
  }
  if (message.seq <= seq) return
  const missed = message.seq > seq + 1
  if (!missed) seq = message.seq
  const before = quakes.value.find(q => sameQuake(q, message.quake)) ?? null
  quakes.value = withQuake(quakes.value, message.quake)
  arrived.trigger({ message, before })
  if (missed) refresh()
}

function onMessage(message: LiveMessage) {
  if (message.type === 'quake') return receive(message)
  source.value = message.source
  // A different number means we missed something, or BMKG withdrew a quake.
  if (message.type !== 'hello' || message.seq === seq) return
  if (fetching) helloSeq = message.seq
  else refresh()
}

/** Call once. Returns a function that stops it. */
export function startQuakes() {
  refresh()
  let poll: ReturnType<typeof setTimeout> | undefined
  function pollIn(wait: number) {
    poll = setTimeout(() => {
      pollIn(POLL_EVERY + (Math.random() - 0.5) * SPREAD)
      // until the first list is in, its own retry is at work
      if (document.visibilityState === 'visible' && phase.value === 'ready') refresh(true)
    }, wait)
  }
  function onOpen(open: boolean) {
    connected.value = open
    if (open) {
      clearTimeout(poll)
      poll = undefined
    } else if (poll === undefined) {
      // every failed reconnect comes here too, and must not put the poll off
      pollIn(POLL_AFTER + Math.random() * SPREAD)
    }
  }
  onOpen(false) // not open yet
  const patience = setTimeout(() => { opening.value = false }, PATIENCE)
  const live = connectLive(LIVE_URL, {
    onMessage,
    onOpen: (open) => {
      opening.value = false
      onOpen(open)
    },
  })
  const wake = () => { if (document.visibilityState === 'visible') live.wake() }
  window.addEventListener('online', wake)
  document.addEventListener('visibilitychange', wake)
  return () => {
    live.close()
    clearTimeout(patience)
    clearTimeout(poll)
    clearTimeout(retry)
    window.removeEventListener('online', wake)
    document.removeEventListener('visibilitychange', wake)
  }
}

export type LiveState = 'connecting' | 'live' | 'late' | 'down' | 'offline'

const state = computed<LiveState>(() => {
  if (!connected.value) return phase.value === 'loading' || (opening.value && phase.value === 'ready') ? 'connecting' : 'offline'
  return source.value.state === 'ok' ? 'live' : source.value.state
})
/** BMKG's messages do not reach us now. Then its silence says nothing. */
const cut = computed(() => state.value !== 'live' && state.value !== 'connecting')

export const useQuakes = () => ({
  quakes: readonly(quakes) as typeof quakes,
  phase: readonly(phase),
  state,
  cut,
  source: readonly(source),
  /** Runs for every new or revised quake pushed while the page is open, and for every new quake and changed tsunami
      message that a list brings later. */
  onQuake: arrived.on,
  find: (id: string) => quakes.value.find(q => hasId(q, id)),
})
