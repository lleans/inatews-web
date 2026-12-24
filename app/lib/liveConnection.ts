/* One WebSocket that keeps itself open: reconnects with backoff and jitter, and notices when a
   connection has gone quiet without closing (common on phones that change network). */

import type { LiveMessage } from '~/types/api'

const FIRST_WAIT = 1000
const LONGEST_WAIT = 30e3
/** A socket that is refused again and again, as when the feed is full, is asked for less often. */
const LONGEST_RECONNECT = 60e3
const PING_EVERY = 25e3
const PONG_WITHIN = 10e3
const WAKE_WITHIN = 5e3

/** Wait before attempt n (0, 1, 2…): doubles up to `longest`, and half of it is random so that
    thousands of pages do not all come back in the same second. */
export function backoff(attempt: number, random = Math.random(), longest = LONGEST_WAIT): number {
  const wait = Math.min(longest, FIRST_WAIT * 2 ** attempt)
  return wait / 2 + (wait / 2) * random
}

interface Handlers {
  onMessage: (message: LiveMessage) => void
  /** true once the socket is open, false as soon as it is lost. */
  onOpen: (open: boolean) => void
}

export function connectLive(url: string, { onMessage, onOpen }: Handlers) {
  let socket: WebSocket | null = null
  let attempt = 0
  let retry: ReturnType<typeof setTimeout> | undefined
  let ping: ReturnType<typeof setTimeout> | undefined
  let pong: ReturnType<typeof setTimeout> | undefined
  let closed = false

  function drop() {
    clearTimeout(retry)
    clearTimeout(ping)
    clearTimeout(pong)
    const old = socket
    socket = null
    old?.close()
  }

  function lost() {
    drop()
    onOpen(false)
    if (!closed) retry = setTimeout(open, backoff(attempt++, Math.random(), LONGEST_RECONNECT))
  }

  /** Whether it is still there: now, and every 25 s from here on. */
  function ask(within = PONG_WITHIN) {
    clearTimeout(ping)
    clearTimeout(pong)
    socket?.send('ping')
    pong = setTimeout(lost, within)
    ping = setTimeout(ask, PING_EVERY)
  }

  function open() {
    drop()
    const mine = socket = new WebSocket(url)
    const current = (fn: () => void) => () => { if (socket === mine) fn() }
    mine.onopen = current(() => {
      attempt = 0
      onOpen(true)
      ping = setTimeout(ask, PING_EVERY)
    })
    mine.onclose = current(lost)
    mine.onmessage = (event: MessageEvent<string>) => {
      if (socket !== mine) return
      clearTimeout(pong)
      if (event.data !== 'pong') onMessage(JSON.parse(event.data) as LiveMessage)
    }
  }

  open()
  return {
    /** The network, the tab or the computer came back: do not sit out the rest of a long wait, nor call what we have
        live before it answers, as a connection can have died meanwhile and still look open. */
    wake() {
      if (closed) return
      if (socket?.readyState === WebSocket.OPEN) return ask(WAKE_WITHIN)
      attempt = 0
      open()
    },
    close() {
      closed = true
      drop()
    },
  }
}
