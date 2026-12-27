// @vitest-environment happy-dom
import type { TsunamiList } from '~/types/api'
import type { Snapshot } from '~/components/detail/seismograms/recorder'
import type { Row } from '~/components/detail/seismograms/useSeismograms'
import { readFileSync } from 'node:fs'
import { TooltipProvider } from 'reka-ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App, type VNode } from 'vue'
import TraceRow from '~/components/detail/seismograms/TraceRow.vue'
import TraceStack from '~/components/detail/seismograms/TraceStack.vue'
import PlaceHeading from '~/components/PlaceHeading.vue'
import EventWater from '~/components/tsunami/EventWater.vue'
import { gaugesOf, stepsOf } from '~/lib/tsunami/events'
import { recordingOf } from '~/lib/tsunami/gauges'

let app: App
function mount(render: () => VNode) {
  app = createApp(() => h(TooltipProvider, () => render()))
  app.mount(document.body.appendChild(document.createElement('div')))
}
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})
const all = <T extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)]
const said = () => all('h2, h3, button, p, a').map(el => (el.getAttribute('aria-label') ?? el.textContent!).trim())

describe('the heading of a place with an instrument', () => {
  it('is its name, quiet lines and the coordinates, in this order', () => {
    mount(() => h(PlaceHeading, { at: { lat: -8.731, lon: 116.072 } }, { default: () => 'Recorded sea level', description: () => h('p', 'Lembar harbour, Lombok') }))
    expect(said()).toEqual(['Recorded sea level', 'Lembar harbour, Lombok', '8.731° S, 116.072° E, open in Google Maps'])
  })
  it.each([
    [{ elevation: 304.6 }, '305 m elevation'], [{ elevation: 1250 }, '1,250 m elevation'], [{ elevation: -7.7 }, 'under 10 m elevation'], [{ elevation: -2907 }, '−2,907 m elevation'],
    [{ elevation: 0 }, 'under 10 m elevation'], [{}, ''],
  ])('says beside the coordinates how high a station stands, as its network publishes it: %o', (known, words) => {
    mount(() => h(PlaceHeading, { at: { lat: -8.731, lon: 116.072, ...known } }, () => 'Lembar'))
    expect(document.querySelector('a')!.parentElement!.textContent).toBe(`8.731° S, 116.072° E${words}`)
    expect(all('button')).toEqual([])
  })
  it('does without what is not known', () => {
    mount(() => h(PlaceHeading, null, () => 'Station'))
    expect(said()).toEqual(['Station'])
  })
})

describe('the heading of a trace', () => {
  const SOURCE = 'https://example.org/recording'
  const row = (source: string) => ({
    code: 'II.KAPI', place: 'Kappang, South Sulawesi', lat: -5.0142, lon: 119.7517, km: 648, marks: [], trace: null, end: 0, note: '',
    words: 'Loading', state: 'loading', waiting: 'Loading…', label: '', source,
  }) as unknown as Row
  const show = (source: string, more = {}) => mount(() => h(TraceRow, { row: row(source), from: 0, to: 1, ...more }))

  it('points at the station, then leads to its recording and to its place', () => {
    const point = vi.fn()
    show(SOURCE, { onPoint: point })
    expect(said().slice(0, 4)).toEqual(['Kappang, South Sulawesi', 'Kappang, South Sulawesi', 'Open this recording at EarthScope', '5.014° S, 119.752° E, open in Google Maps'])
    document.querySelector<HTMLElement>('h3 button')!.click()
    expect(point).toHaveBeenCalledOnce()
    const [recording] = all<HTMLAnchorElement>('a')
    expect([recording!.href, recording!.target, recording!.rel, recording!.textContent]).toEqual([SOURCE, '_blank', 'noopener noreferrer', ''])
  })
  it('has no arrow while there is no recording, but the room for it', () => {
    const parts = () => document.querySelector('h3')!.parentElement!.children.length
    show(SOURCE)
    const before = parts()
    app.unmount()
    document.body.replaceChildren()
    show('')
    expect(said()).not.toContain('Open this recording at EarthScope')
    expect(parts()).toBe(before)
  })
  it('leaves only its two links to use where another link covers it', () => {
    show(SOURCE, { covered: true })
    expect(all('button')).toEqual([])
    expect(all('a').map(a => a.closest('[inert]'))).toEqual([null, null])
    expect(all('div').find(el => el.textContent === 'Loading…')!.closest('[inert]')).not.toBeNull()
  })
  function stack() {
    mount(() => h(TraceStack, { rows: [row(SOURCE)], without: [], view: { from: 0, to: 600e3, origin: 0, rolling: false } as Snapshot, age: () => '', active: null }))
    return document.querySelector('[role=group]')!
  }
  it('gives the time under the pointer, but not over a link, which says something itself', async () => {
    const box = stack()
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 300))
    async function timeAt(place: Element) {
      place.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 50, clientY: 100, pointerType: 'mouse' }))
      await nextTick()
      return document.querySelector('[aria-live]')!.textContent
    }
    expect(await timeAt(box)).toBe('07:05:00 WIB · 5 min 00 s after the quake')
    for (const link of all('a')) expect(await timeAt(link)).toBe('')
    expect(await timeAt(document.querySelector('h3 button')!)).toBe('07:05:00 WIB · 5 min 00 s after the quake')
  })
  it('reads the time by the arrow keys, but not by those pressed on something in it', async () => {
    const box = stack()
    async function press(place: Element) {
      place.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      await nextTick()
      return document.querySelector('[aria-live]')!.textContent
    }
    for (const own of all('a, button')) expect(await press(own)).toBe('')
    expect(await press(box)).toBe('07:05:03 WIB · 5 min 03 s after the quake')
  })
})

describe('the recorded sea level', () => {
  const { events } = JSON.parse(readFileSync('test/fixtures/tsunamis.json', 'utf8')) as TsunamiList
  const event = events.find(e => e.id === '20260815050037')!
  const gauges = gaugesOf(stepsOf(event))
  const recorded = recordingOf(event, gauges, null)
  const quakeAt = Date.parse(event.time)
  const settle = () => new Promise(done => setTimeout(done, 20))

  it('says whose it is and where that gauge stands above the picture, and keeps saying it when the recording arrives', async () => {
    let answer!: (rows: Response) => void
    vi.stubGlobal('fetch', () => new Promise((resolve) => { answer = resolve }))
    vi.stubGlobal('IntersectionObserver', class {
      constructor(readonly tell: (all: object[]) => void) {}
      observe(target: Element) { this.tell([{ isIntersecting: true, target, time: 1 }]) }
      disconnect() {}
    })
    mount(() => h(EventWater, { event, gauges, recorded, unheard: false, pointed: null }))
    await settle()
    const WORDS = ['Recorded sea level', 'Lembar', 'Nearest public recording, 586 km away', '8.731° S, 116.072° E, open in Google Maps']
    const section = () => all('section').at(-1)!
    const heading = document.querySelector('section:last-of-type h2')!
    const words = () => said().filter(w => WORDS.includes(w))
    expect(words()).toEqual(WORDS)
    expect(section().textContent).toContain('Loading…')

    // 18 hours of a calm sea with one wave, as IOC sends them
    const rows = Array.from({ length: 1080 }, (_, i) => {
      const at = quakeAt - 8 * 3600e3 + i * 60e3
      const wave = at > quakeAt + 3600e3 && at < quakeAt + 2 * 3600e3 ? 0.2 * Math.sin((at - quakeAt) / 300e3) : 0
      return { slevel: 1 + wave, stime: new Date(at).toISOString().slice(0, 19).replace('T', ' '), sensor: 'rad' }
    })
    answer(Response.json(rows))
    await settle()
    expect(section().textContent).not.toContain('Loading…')
    expect(words()).toEqual(WORDS)
    expect(section().contains(heading)).toBe(true) // the same one, so it did not move
    const [place] = all('section:last-of-type a')
    const [play] = all('section:last-of-type button')
    const chart = document.querySelector('[role=slider]')!
    for (const part of [place!, play!]) expect(part.compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(play!.getAttribute('aria-label')).toBe('Play the recording')
    play!.click()
    await settle()
    expect(play!.getAttribute('aria-label')).toBe('Pause')
  })
})
