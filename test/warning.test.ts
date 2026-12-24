// @vitest-environment happy-dom
/* A tsunami warning in force, on the real pages: whatever quake a page is about, it says so, and nothing of ours denies it.
   Nor does it while BMKG cannot be reached: then its silence says nothing. */
import type { Alert, LiveMessage, Quake, TsunamiEvent } from '~/types/api'
import { NuxtLink } from '#components'
import { TooltipProvider } from 'reka-ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, effectScope, h, onBeforeUnmount, type App } from 'vue'
import { createMemoryHistory, createRouter, RouterView, useRoute, type Router } from 'vue-router'

const MINUTE = 60e3
const NOW = Date.parse('2026-12-24T11:12:00Z')
const quake = (id: string, minutesAgo: number, more: Partial<Quake> = {}): Quake => ({
  id, bmgId: id, wibIds: [], time: new Date(NOW - minutesAgo * MINUTE).toISOString(), lat: -8.4, lon: 121.4, depth: 12, mag: 2.4, place: 'Flores Region', placeLang: 'en',
  reviewed: false, phases: 9, felt: null, tsunami: null, firstSeen: '', updatedAt: '', ...more,
})
const HEADLINE = 'Peringatan Dini TSUNAMI yang disebabkan oleh gempa Mag:7.7'
const warning = { subject: 'Warning Tsunami PD-2', headline: HEADLINE, ended: false }
/** BMKG's newest alert for it is a felt one, which belongs to no tsunami. */
const main = quake('main', 6, { mag: 7.7, wibIds: ['20261224181100', '20261224180900'], tsunami: warning })
const over = { ...main, tsunami: { ...warning, headline: 'telah berakhir', ended: true } }
const after = quake('after', 1, { mag: 5.2 })
/** Another tsunami quake, some hours before, whose warning BMKG has ended. */
const earlier = quake('earlier', 300, { mag: 7, wibIds: ['20261224131200'], tsunami: { ...warning, ended: true } })
const alert = (potential: string): Alert => ({ wibId: '20261224181300', subject: 'Gempa M>5', headline: '', description: '', instructions: [], area: '', potential, felt: null, sentAt: null })
const CLEAR = alert('tidak berpotensi TSUNAMI')
const FELT = alert('Gempa ini dirasakan untuk diteruskan pada masyarakat')

/** Every sentence of ours that sounds as if there were no warning. */
const DENIAL = /No tsunami|not mentioned|warning (has )?ended|not closed/i
const WARNING = /tsunami warning/i

let list: Quake[]
let alerts: Alert[]
let events: TsunamiEvent[]
let seq: number
/** The list waits for this. */
let held: Promise<void> | undefined
/** The list does not load. */
let failing: boolean
let app: App
let router: Router

/** The browser's notifications, in place of real ones. */
class Note {
  static permission = 'granted'
  static all: Note[] = []
  constructor(readonly title: string, readonly options: { body: string, tag: string, data: string }) { Note.all.push(this) }
}
const play = vi.fn()
const vibrate = vi.fn()
class Socket {
  static last: Socket
  onopen?: () => void
  onclose?: () => void
  onmessage?: (e: { data: string }) => void
  constructor() { Socket.last = this }
  send() {}
  close() {}
  say(message: LiveMessage) { this.onmessage?.({ data: JSON.stringify(message) }) }
}

const settle = () => vi.advanceTimersByTimeAsync(300)
const text = (selector: string) => document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
const page = () => text('main')
const popup = () => text('#app > section')
/** The quake at the top of the live page. */
const leading = () => document.querySelector('main section a')?.getAttribute('href')
/** BMKG sends something while the page is open. `was`: the id it had until now. */
async function push(next: Quake, was = next.id) {
  const kind = list.some(q => q.id === was) ? 'update' : 'new'
  list = [...list.filter(q => q.id !== was), next].sort((a, b) => b.time.localeCompare(a.time))
  Socket.last.say({ type: 'quake', seq: ++seq, kind, quake: next, changed: [] })
  await settle()
}
async function pass(minutes: number) {
  vi.setSystemTime(Date.now() + minutes * MINUTE)
  await vi.advanceTimersByTimeAsync(1000)
  await settle()
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  vi.resetModules()
  ;[list, alerts, events, seq, held, failing] = [[main], [], [], 1, undefined, false]
  Note.all = []
  play.mockClear()
  vibrate.mockClear()
  vi.doMock('~/composables/useSound', () => ({ useSound: () => ({ play }) }))
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  localStorage.clear()
  vi.stubGlobal('fetch', async (url: string) => {
    const [, , what, id, part] = new URL(url).pathname.split('/')
    if (what === 'quakes' && !id) {
      await held
      if (failing) throw new TypeError('failed')
    }
    const answer = part ? { state: 'none', gfzId: null, picks: [] }
      : id ? { quake: list.find(q => q.id === id), alerts, revisions: [], felt: [], shaking: [], focal: null, tensor: null, images: [], narrativeHtml: null }
        : what === 'quakes' ? { seq, generatedAt: '', quakes: list, source: { state: 'ok', lastOkAt: null } }
          : what === 'station-history' ? { generatedAt: '', quakes: [], stations: {} } : { generatedAt: '', stations: [], events }
    return new Response(JSON.stringify(answer))
  })
  vi.stubGlobal('WebSocket', Socket)
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('Notification', Note)
  vi.stubGlobal('useRoute', useRoute)
  vi.stubGlobal('useRouter', () => router)
  vi.stubGlobal('useHead', () => {})
  vi.stubGlobal('definePageMeta', () => {})
  vi.stubGlobal('useColorMode', () => ({ preference: 'dark', value: 'dark' }))
  vi.stubGlobal('navigateTo', (to: string) => router.push(to))
})
afterEach(() => {
  app.unmount()
  vi.doUnmock('~/composables/useSound')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** The site as app.vue starts it, without the map. `connected`: the socket is open at once. */
async function open(path: string, connected = true) {
  const { startClock } = await import('~/composables/useNow')
  const { startArrivals } = await import('~/composables/useArrivals')
  const { startAreaAlert, useAreaAlert } = await import('~/composables/useAreaAlert')
  const { startQuakes } = await import('~/composables/useQuakes')
  const AlertMessages = (await import('~/components/alert/AlertMessages.vue')).default
  const [Live, QuakePage, Tsunamis] = (await Promise.all([import('~/pages/index.vue'), import('~/pages/quake/[id]/[[tab]].vue'), import('~/pages/tsunami/index.vue')])).map(p => p.default)
  router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: Live! }, { path: '/quake/:id/:tab?', component: QuakePage! }, { path: '/tsunami/:id?', component: Tsunamis! }],
  })
  app = createApp(defineComponent(() => {
    startClock()
    startArrivals()
    startAreaAlert()
    onBeforeUnmount(startQuakes())
    return () => h(TooltipProvider, null, () => [h(RouterView), h(AlertMessages)])
  }))
  app.component('NuxtLink', NuxtLink)
  app.use(router)
  document.body.innerHTML = '<div id="app"></div>'
  await router.push(path)
  app.mount('#app')
  await settle()
  if (connected) await connect()
  return useAreaAlert()
}
async function connect() {
  Socket.last.onopen?.()
  Socket.last.say({ type: 'hello', seq, serverTime: '', source: { state: 'ok', lastOkAt: null } })
  await settle()
}

describe('the live page', () => {
  it('stays with the warned quake while others follow, for hours', async () => {
    await open('/')
    expect(page()).toContain('Latest strong or felt earthquake')
    for (const next of [after, quake('small', 0.5)]) {
      await push(next)
      expect(leading()).toBe('/quake/main')
      expect(page()).toContain(HEADLINE)
      expect(page()).not.toMatch(DENIAL)
    }
    await pass(150)
    expect(leading()).toBe('/quake/main')
    expect(page()).toContain(HEADLINE)
    expect(page()).not.toMatch(DENIAL)
  })
  it('does not call the warned quake the latest once another strong one has followed', async () => {
    await open('/')
    await push(after)
    expect(page()).not.toContain('Latest')
    expect(document.querySelector('[aria-label*="Latest"]')).toBeNull()
  })
  it('shows the start of a message that is a page long, and all of it on the other pages if asked', async () => {
    const LONG = `${HEADLINE}, telah terdeteksi di ${'BITUNG,INDONESIA(14:20WIB)0.21m, '.repeat(30)}`
    const words = () => [...document.querySelectorAll('main [role="alert"] [lang="id"]')].map(e => [e.textContent, e.classList.contains('line-clamp-4')])
    const button = () => [...document.querySelectorAll('main [role="alert"] button')].find(b => b.textContent === 'Read all') as HTMLElement | undefined
    await open('/')
    expect(words()).toEqual([[HEADLINE, false]])
    await push({ ...main, tsunami: { ...warning, headline: LONG } })
    expect(words()).toEqual([[LONG, true]])
    await router.push('/quake/main')
    await settle()
    expect(words()).toEqual([[LONG, true]])
    button()!.click()
    await settle()
    expect(words()).toEqual([[LONG, false]])
    expect(button()).toBeUndefined()
    await push(main) // a short one needs no button
    expect(words()).toEqual([[HEADLINE, false]])
    expect(button()).toBeUndefined()
  })
  it('goes on as before when BMKG ends the warning', async () => {
    await open('/')
    await push(over)
    expect(leading()).toBe('/quake/main')
    expect(page()).toContain('BMKG’s tsunami warning has ended.')
    await push(after)
    expect(leading()).toBe('/quake/after')
    expect(page()).toContain('No tsunami message from BMKG so far.')
    expect(page()).not.toContain(HEADLINE)
  })
  it('lets go of a warning that BMKG has not closed for a day, all of it at once', async () => {
    await open('/')
    await push(after)
    await pass(24 * 60 - 6.5)
    expect(leading()).toBe('/quake/main')
    await pass(0.6) // the day is over, but not the page's minute
    expect([leading(), page().includes(HEADLINE)]).toEqual(['/quake/main', true])
    await pass(2)
    expect(leading()).toBe('/quake/after')
    expect(page()).not.toMatch(WARNING)
  })
})

describe('a message over the page', () => {
  it('about an aftershock tells of the warning in force', async () => {
    await open('/tsunami')
    await push(after)
    expect(popup()).toContain('New strong earthquake')
    expect(popup()).toContain(HEADLINE)
    expect(popup()).not.toMatch(DENIAL)
    expect(document.querySelector('#app > section a[href^="/tsunami"]')?.getAttribute('href')).toBe('/tsunami/main')
    await push(over)
    expect(popup()).toContain('No tsunami message from BMKG so far.')
  })
  it('claims nothing while the list, which knows of the warning, does not load', async () => {
    failing = true
    await open('/tsunami')
    await push(after)
    expect(popup()).toContain('New strong earthquake')
    expect(popup()).not.toMatch(DENIAL)
    failing = false
    await vi.advanceTimersByTimeAsync(10e3)
    expect(popup()).toContain(HEADLINE)
  })
  it('and the page under it each show their own quake’s warning, when there are two', async () => {
    await open('/quake/main')
    await push({ ...after, wibIds: ['20261224181300'], tsunami: { ...warning, headline: 'Yang kedua' } })
    expect(popup()).toContain('Yang kedua')
    expect(popup()).not.toContain(HEADLINE)
    expect(page()).toContain(HEADLINE)
    expect(page()).not.toContain('Yang kedua')
  })
  it('knows of the end that came while there was no connection', async () => {
    const { hit } = await open('/')
    hit.value = main
    await settle()
    expect(popup()).toContain(HEADLINE)
    list = [over]
    Socket.last.say({ type: 'hello', seq: ++seq, serverTime: '', source: { state: 'ok', lastOkAt: null } })
    await settle()
    expect(popup()).toContain('BMKG’s tsunami warning has ended.')
    expect(popup()).not.toContain(HEADLINE)
  })
  it('in the browser’s own notification too', async () => {
    const { alert: area } = await open('/')
    area.value = { area: { kind: 'near', lat: -8.4, lon: 121.4 }, minMag: 4 }
    await push(after)
    expect(Note.all).toMatchObject([{ title: 'M5.2 earthquake in your area', options: { body: 'Flores Region. BMKG has issued a tsunami warning. Unofficial: check BMKG for tsunami information.' } }])
    await push(over)
    await push(quake('later', 0.1, { mag: 5.1 }))
    expect(Note.all.at(-1)).toMatchObject({ title: 'M5.1 earthquake in your area', options: { body: 'Flores Region. Unofficial: check BMKG for tsunami information.' } })
  })
})

describe('the area alert', () => {
  const [QUAKE, WARNING] = ['M7.6 earthquake in your area', 'BMKG tsunami warning']
  const strong = quake('strong', 2, { mag: 7.6 })
  const alarmed = { ...strong, wibIds: ['20261224181300'], tsunami: warning }
  const titles = () => Note.all.map(n => n.title)
  /** The alert is on before anything happens. */
  async function wait() {
    list = []
    const { alert: area } = await open('/')
    area.value = { area: { kind: 'near', lat: -8.4, lon: 121.4 }, minMag: 4 }
  }

  it('tells of the warning that follows a quake in every way it has, also when the reader closed the first message', async () => {
    await wait()
    await push(strong)
    expect(titles()).toEqual([QUAKE])
    document.querySelector<HTMLElement>('#app > section button')!.click()
    await settle()
    expect(popup()).toBe('')
    await push(alarmed)
    expect(popup()).toContain(HEADLINE)
    expect(titles()).toEqual([QUAKE, WARNING])
    expect(Note.all[1]!.options).toMatchObject({ body: 'M7.6 Flores Region. Unofficial: follow BMKG’s instructions.', data: '/quake/strong' })
    expect(Note.all[1]!.options.tag).not.toBe(Note.all[0]!.options.tag) // or it would replace the first without a sound
    expect(play.mock.calls).toEqual([['area'], ['tsunami']])
    expect(vibrate).toHaveBeenCalledTimes(2)
  })
  it('tells once of a quake that comes with its warning, and not again for the next message or under BMKG’s own id', async () => {
    await wait()
    await push({ ...alarmed, id: '20261224181300', bmgId: null })
    await push(alarmed, '20261224181300')
    await push({ ...alarmed, wibIds: ['20261224182000', '20261224181300'], tsunami: { ...warning, subject: 'Warning Tsunami PD-3.1' } })
    expect(titles()).toEqual([WARNING])
    expect(vibrate).toHaveBeenCalledTimes(1)
  })
  it('nor when BMKG had listed the quake and its warning apart', async () => {
    await wait()
    await push(strong)
    await push({ ...alarmed, id: '20261224181300', bmgId: null, time: new Date(NOW - 2.1 * MINUTE).toISOString() })
    expect(titles()).toEqual([QUAKE, WARNING])
    list = list.filter(q => q.id !== '20261224181300')
    await push(alarmed)
    expect(titles()).toEqual([QUAKE, WARNING])
  })
  it('tells of a new warning after BMKG has ended the first', async () => {
    await wait()
    await push(alarmed)
    await push({ ...alarmed, tsunami: over.tsunami })
    expect(titles()).toEqual([WARNING])
    await push({ ...alarmed, wibIds: ['20261224190000', '20261224181300'] })
    expect(titles()).toEqual([WARNING, WARNING])
    expect(Note.all[1]!.options.tag).not.toBe(Note.all[0]!.options.tag)
  })
  it.each<[string, Quake[]]>([['the warning', [strong]], ['the quake and its warning', []]])('tells an hour later of %s that came while the page was asleep', async (_, before) => {
    await wait()
    for (const q of before) await push(q)
    Socket.last.onclose?.()
    list = [alarmed]
    seq += 1
    await pass(60)
    expect(titles()).toEqual(before.map(() => QUAKE))
    await connect()
    expect(titles()).toEqual([...before.map(() => QUAKE), WARNING])
    expect(popup()).toContain(HEADLINE)
  })
  it('tells of it when BMKG has moved the quake out of the area since', async () => {
    await wait()
    await push(strong)
    await push({ ...alarmed, lat: 3, lon: 127 })
    expect(titles()).toEqual([QUAKE, WARNING])
  })
  it('takes its message back when BMKG withdraws the quake', async () => {
    await wait()
    await push(strong)
    expect(popup()).toContain('Earthquake in your area')
    list = []
    Socket.last.say({ type: 'hello', seq: ++seq, serverTime: '', source: { state: 'ok', lastOkAt: null } })
    await settle()
    expect(popup()).toBe('')
  })
  it('leaves a quake outside the area to the tone, and says nothing of a warning that was there before the page', async () => {
    await wait()
    await push({ ...strong, lat: 3, lon: 127 })
    await push({ ...alarmed, lat: 3, lon: 127 })
    expect(play.mock.calls).toEqual([['quake'], ['tsunami']])
    app.unmount()
    vi.resetModules()
    list = [quake('main', 40, { mag: 7.7, wibIds: ['20261224180900'], tsunami: warning })]
    const { alert: area } = await open('/')
    area.value = { area: { kind: 'near', lat: -8.4, lon: 121.4 }, minMag: 4 }
    await push({ ...list[0]!, tsunami: { ...warning, subject: 'Warning Tsunami PD-3.1' } })
    expect(titles()).toEqual([])
    expect(popup()).toBe('')
    expect(vibrate).not.toHaveBeenCalled()
  })
})

describe('the page of another quake', () => {
  it.each<[string, Quake, Alert[]]>([
    ['without a message', after, []],
    ['whose message does not mention a tsunami', after, [FELT]],
    ['whose own warning has ended', earlier, []],
  ])('%s tells of the warning in force, on every tab', async (_, other, its) => {
    [list, alerts] = [[main, other].sort((a, b) => b.time.localeCompare(a.time)), its]
    await open(`/quake/${other.id}`)
    expect(page()).toContain(HEADLINE)
    expect(page()).not.toMatch(DENIAL)
    expect([...document.querySelectorAll('main a[href^="/tsunami"]')].map(a => a.getAttribute('href'))).toEqual(['/tsunami/main'])
    await router.push(`/quake/${other.id}/updates`)
    await settle()
    expect(page()).toMatch(/BMKG tsunami warning/)
    await push(over)
    expect(page()).not.toMatch(/BMKG tsunami warning/)
    await router.push(`/quake/${other.id}/overview`)
    await settle()
    expect(page()).toMatch(DENIAL)
  })
  it('does not say that there is no message before the list is in, which knows of the warning', async () => {
    let answer!: () => void
    held = new Promise((done) => { answer = done })
    list = [after, main]
    await open('/quake/after')
    expect(page()).toContain('About this data') // the details are
    expect(page()).not.toMatch(DENIAL)
    answer()
    await settle()
    expect(page()).toContain(HEADLINE)
  })
  it('puts the warning before BMKG’s word that this quake brings no tsunami, and nothing green beside it', async () => {
    [list, alerts] = [[after, main], [CLEAR]]
    await open('/quake/after')
    expect(page()).toMatch(new RegExp(`${HEADLINE}.*No tsunami expected from this quake, says BMKG`))
    expect(document.querySelector('main .text-ok')).toBeNull()
    await push(over)
    expect(page()).not.toMatch(WARNING)
    expect(page()).toContain('No tsunami expected, says BMKG')
    expect(document.querySelector('main .text-ok')).not.toBeNull()
  })
})

it.each<[string, Alert[], string]>([
  ['has no message', [], 'No tsunami message from BMKG'],
  ['has one that does not mention a tsunami', [FELT], 'Tsunami not mentioned by BMKG'],
])('says "so far" in the first ten minutes of a quake that %s', async (_, its, later) => {
  [list, alerts] = [[after], its]
  await open('/quake/after')
  expect(page()).toContain('No tsunami message so far from BMKG')
  await router.push('/')
  await settle()
  expect(page()).toContain('No tsunami message from BMKG so far.')
  await pass(10)
  expect(page()).toContain('No tsunami message from BMKG.')
  await router.push('/quake/after')
  await settle()
  expect(page()).toContain(later)
  expect(page()).not.toContain('so far')
})

it('says on every tab where a quake was, with the way to Google Maps, and moves with BMKG’s revision', async () => {
  const place = () => [...document.querySelectorAll<HTMLAnchorElement>('main a[href*="google.com/maps"]')].map(a => [a.textContent?.trim(), a.getAttribute('aria-label'), new URL(a.href).searchParams.get('query'), a.target, a.rel])
  list = [{ ...after, lat: -6.999, lon: 105.31 }]
  await open('/quake/after')
  const before = [['6.999° S, 105.310° E', '6.999° S, 105.310° E, open in Google Maps', '-6.999,105.31', '_blank', 'noopener noreferrer']]
  expect(place()).toEqual(before)
  await router.push('/quake/after/updates')
  await settle()
  expect(place()).toEqual(before)
  await push({ ...after, lat: 0.52, lon: 97.4 })
  expect(place()).toEqual([['0.52° N, 97.40° E', '0.52° N, 97.40° E, open in Google Maps', '0.52,97.4', '_blank', 'noopener noreferrer']])
})

describe('the way to a tsunami', () => {
  const event = (id: string, quakeId: string | null, ...wibIds: string[]): TsunamiEvent => ({
    id, quakeId, state: 'active', time: main.time, lat: -8.4, lon: 121.4, depth: 15, mag: 7.7, place: '', placeLang: 'id',
    messages: wibIds.map(wibId => ({ wibId, stage: 'PD-2', sentAt: null, headline: HEADLINE, mag: 7.7, lat: -8.4, lon: 121.4, maps: { warning: null, arrival: null, height: null }, zones: [], gauges: [] })),
  })
  it('goes by the quake’s id, also when BMKG’s newest alert for it is a felt one', async () => {
    const links = () => [...document.querySelectorAll('main a[href^="/tsunami/"]')].map(a => [a.textContent?.trim(), a.getAttribute('href')])
    await open('/')
    expect(links()).toEqual([['Coasts and heights', '/tsunami/main']])
    await push({ ...main, tsunami: over.tsunami })
    expect(links()).toEqual([['See the tsunami', '/tsunami/main']])
    await router.push('/quake/main')
    await settle()
    expect(links()).toEqual([['See the tsunami', '/tsunami/main']])
  })
  it('finds its event by every id of the quake, now and before, and by that of any message', async () => {
    // BMKG gave the first quake its own id after this list was made. The second has two events. The live list has no "old".
    list = [main, quake('twice', 3000, { mag: 7, wibIds: ['20261222101500', '20261222100500', '20261222090500'], tsunami: over.tsunami })]
    events = [event('20261224180900', '20261224181100', '20261224180900'), event('20261222100500', 'twice', '20261222101500', '20261222100500'), event('20261222090500', 'twice', '20261222090500'), event('20261201090500', 'old', '20261201090500')]
    await open('/')
    const { useTsunamis } = await import('~/components/tsunami/useTsunamis')
    const scope = effectScope()
    const { find } = scope.run(useTsunamis)!
    await settle()
    const found = (id: string) => find(id)?.id ?? null
    for (const id of ['main', '20261224181100', '20261224180900']) expect(found(id), id).toBe('20261224180900')
    for (const id of ['twice', '20261222101500', '20261222100500']) expect(found(id), id).toBe('20261222100500')
    expect(found('20261222090500')).toBe('20261222090500')
    for (const id of ['old', '20261201090500']) expect(found(id), id).toBe('20261201090500')
    for (const id of ['20261224181101', 'after', '']) expect(found(id), id).toBeNull()
    scope.stop()
  })
})

describe('while BMKG cannot be reached', () => {
  const CUT = 'We cannot reach BMKG’s messages now'
  const CUTS = ['late', 'down', 'offline'] as const
  async function cut(how: typeof CUTS[number]) {
    if (how === 'offline') Socket.last.onclose?.()
    else Socket.last.say({ type: 'status', source: { state: how, lastOkAt: null } })
    await settle()
  }
  const links = () => [...document.querySelectorAll('#app a')].map(a => a.textContent)

  it.each<[string, string, Alert[]]>([
    ['the live page', '/', []],
    ['the page of a quake without a message', '/quake/after', []],
    ['the page of one whose message does not mention a tsunami', '/quake/after', [FELT]],
    ['the tsunami page', '/tsunami', []],
  ])('%s does not take silence for an answer', async (_, path, its) => {
    [list, alerts] = [[after], its]
    await open(path)
    expect(page()).toMatch(DENIAL)
    for (const how of CUTS) {
      await cut(how)
      expect(page()).toContain(CUT)
      expect(page()).not.toMatch(DENIAL)
    }
    await pass(1)
    await connect()
    expect(page()).toMatch(DENIAL)
    expect(page()).not.toContain(CUT)
  })
  it('a message over the page does not either', async () => {
    list = []
    await open('/tsunami')
    await push(after)
    for (const how of CUTS) {
      await cut(how)
      expect(popup()).toContain(`${CUT}.Check BMKG`)
      expect(popup()).not.toMatch(DENIAL)
    }
  })
  it.each([['/', []], ['/quake/after', []], ['/quake/after', [FELT]]])('%s claims nothing while the first connection is being made', async (path, its) => {
    [list, alerts] = [[after], its]
    await open(path, false)
    expect(page()).not.toMatch(DENIAL)
    expect(page()).not.toContain(CUT)
    expect(links()).toContain('Check BMKG')
    await connect()
    expect(page()).toMatch(DENIAL)
  })
  it.each<[string, string, Quake[], Alert[], string]>([
    ['a warning in force', '/', [main], [], HEADLINE],
    ['that of another quake', '/quake/after', [after, main], [], HEADLINE],
    ['one that has ended', '/', [over], [], 'BMKG’s tsunami warning has ended.'],
    ['one that has ended, on its page', '/quake/main', [over], [], 'Tsunami warning ended, says BMKG'],
    ['BMKG’s word that a quake brings no tsunami', '/quake/after', [after], [CLEAR], 'No tsunami expected, says BMKG'],
  ])('%s stays', async (_, path, quakes, its, words) => {
    [list, alerts] = [quakes, its]
    await open(path, false)
    expect(page()).toContain(words)
    await connect()
    for (const how of CUTS) {
      await cut(how)
      expect(page()).toContain(words)
      expect(page()).not.toContain(CUT)
    }
  })
})
