// @vitest-environment happy-dom
/* The page of a tsunami while BMKG's messages do not reach us: then their silence says nothing. */
import type { Quake, TsunamiEvent, TsunamiList } from '~/types/api'
import { NuxtLink } from '#components'
import { readFileSync } from 'node:fs'
import { TooltipProvider } from 'reka-ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, onBeforeUnmount, type App } from 'vue'
import { createMemoryHistory, createRouter, RouterView, useRoute } from 'vue-router'

const HOUR = 3600e3
const { events } = JSON.parse(readFileSync('test/fixtures/tsunamis.json', 'utf8')) as TsunamiList
/** 10 October 2025 as it was at first: BMKG's first message has no gauge. */
const october = events.find(e => e.id === '20251010085144')!
const first = october.messages.at(-1)!
const FIRST: TsunamiEvent = { ...october, state: 'active', messages: [first] }
const SENT = Date.parse(first.sentAt!)
const CUT = 'We cannot reach BMKG’s messages now.'

let known: TsunamiEvent[]
/** The list of tsunamis does not load. */
let failing: boolean
let app: App
class Socket {
  static last: Socket
  onopen?: () => void
  onclose?: () => void
  onmessage?: (e: { data: string }) => void
  constructor() { Socket.last = this }
  send() {}
  close() {}
}

const settle = () => vi.advanceTimersByTimeAsync(300)
const page = () => document.querySelector('main')!.textContent!.replace(/\s+/g, ' ')
const say = (message: object) => Socket.last.onmessage?.({ data: JSON.stringify(message) })
const source = (state: string) => ({ state, lastOkAt: null })
/** The ways in which BMKG's messages stop coming, and the way back. */
const CUTS: Record<string, () => void> = {
  late: () => say({ type: 'status', source: source('late') }),
  down: () => say({ type: 'status', source: source('down') }),
  offline: () => Socket.last.onclose?.(),
}
async function connect() {
  await vi.advanceTimersByTimeAsync(2000) // the page makes a new socket for one that was lost
  Socket.last.onopen?.()
  say({ type: 'hello', seq: 1, serverTime: '', source: source('ok') })
  await settle()
}

beforeEach(() => {
  vi.useFakeTimers({ now: SENT + 60e3 })
  vi.resetModules()
  ;[known, failing] = [[FIRST], false]
  const quake = { ...october, wibIds: [first.wibId], tsunami: { subject: 'Warning Tsunami PD-1', headline: first.headline, ended: false } } as unknown as Quake
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/v1/quakes')) return Response.json({ seq: 1, generatedAt: '', quakes: [quake], source: source('ok') })
    if (failing) throw new TypeError('failed')
    return Response.json({ generatedAt: '', events: known })
  })
  vi.stubGlobal('WebSocket', Socket)
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('useRoute', useRoute)
  vi.stubGlobal('useHead', () => {})
  vi.stubGlobal('definePageMeta', () => {})
  vi.stubGlobal('useColorMode', () => ({ value: 'dark' }))
})
afterEach(() => {
  app.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
async function open() {
  const { startClock } = await import('~/composables/useNow')
  const { startQuakes } = await import('~/composables/useQuakes')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }, { path: '/tsunami/:id', component: (await import('~/pages/tsunami/[id].vue')).default }] })
  app = createApp(defineComponent(() => {
    startClock()
    onBeforeUnmount(startQuakes())
    return () => h(TooltipProvider, null, () => h(RouterView))
  }))
  app.component('NuxtLink', NuxtLink)
  app.use(router)
  document.body.innerHTML = '<main></main>'
  await router.push(`/tsunami/${first.wibId}`)
  app.mount('main')
  await settle()
  await connect()
}

describe('while BMKG cannot be reached, the page of a tsunami', () => {
  it.each<[string, string, () => void]>([
    ['no gauge has reported', 'No gauge has reported yet.', () => {}],
    ['no coast is named', 'No coasts or heights yet.', () => { known = [] }],
    ['BMKG has not closed the warning', 'No closing message from BMKG.', () => { vi.setSystemTime(SENT + 25 * HOUR) }],
  ])('does not say that %s', async (_, claim, given) => {
    given()
    await open()
    expect(page()).toContain(claim)
    for (const [how, cut] of Object.entries(CUTS)) {
      cut()
      await settle()
      expect(page(), how).not.toContain(claim)
      expect(page(), how).toContain(CUT)
    }
    await connect()
    expect(page()).toContain(claim)
    expect(page()).not.toContain(CUT)
    // the connection is there, but not our own list of the messages
    failing = true
    CUTS.offline!()
    await connect()
    expect(page()).not.toContain(claim)
    expect(page()).toContain(CUT)
  })
  it('still says that no gauge reported a height once the warning has ended', async () => {
    known = [{ ...october, messages: [october.messages[0]!, first] }]
    await open()
    for (const cut of [() => {}, ...Object.values(CUTS)]) {
      cut()
      await settle()
      expect(page()).toContain('No gauge reported a height.')
      expect(page()).not.toContain(CUT)
    }
  })
})
