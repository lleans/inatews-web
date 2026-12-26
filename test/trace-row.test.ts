// @vitest-environment happy-dom
/* What the box of a station says until its recording is there, with a made-up data service and fake timers. */
import type { QuakeDetail } from '~/types/api'
import { readFileSync } from 'node:fs'
import { TooltipProvider } from 'reka-ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import SeismogramsTab from '~/components/detail/SeismogramsTab.vue'

/** How many seconds the service takes to answer. */
let takes: number
vi.mock('~/lib/seismo/waveforms', async original => ({
  ...await original<typeof import('~/lib/seismo/waveforms')>(),
  fetchRecords: (_station: unknown, start: number, end: number, signal: AbortSignal) => new Promise((resolve, reject) => {
    setTimeout(resolve, takes * 1000, [{ start, rate: 1, samples: Array(Math.floor((end - start) / 1000)).fill(0) }])
    signal.addEventListener('abort', () => reject(signal.reason))
  }),
}))

const detail = JSON.parse(readFileSync('test/fixtures/quake-bmg2026yrvr.json', 'utf8')) as QuakeDetail
let app: App
let quakes = 0
/** The tab of a quake `minutes` old. Each is another one: live stays off for one whose reader switched it off. */
function open(minutes: number) {
  const quake = { ...detail.quake, id: `q${quakes++}`, time: new Date(Date.now() - minutes * 60e3).toISOString() }
  app = createApp(() => h(TooltipProvider, () => h(SeismogramsTab, { detail: { ...detail, quake } })))
  app.mount(document.body.appendChild(document.createElement('div')))
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', () => new Promise(() => {})) // our API, asked for the first station
  vi.stubGlobal('useRoute', () => ({ params: { id: 'q' } }))
  takes = 60
})
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000)
/** How many of the four boxes say that they are loading, and how many that the service is slow. */
const boxes = () => ['Loading…', 'Slow service, still waiting…'].map(words => document.body.textContent!.split(words).length - 1)
function press(label: string) {
  [...document.querySelectorAll('button')].find(b => b.textContent === label)!.click()
  return nextTick()
}
async function countsFromHere() {
  expect(boxes()).toEqual([4, 0])
  await wait(7.9)
  expect(boxes()).toEqual([4, 0])
  await wait(0.2)
  expect(boxes()).toEqual([0, 4])
}

it('says after 8 s that the service is slow', async () => {
  open(60)
  await countsFromHere()
})

it('says so 8 s after the start of a later load, however long the tab has been open', async () => {
  takes = 2
  open(60)
  await wait(60)
  expect(boxes()).toEqual([0, 0])
  takes = 60
  await press('Live now')
  await countsFromHere()
})

it('does not say so of a load that ends sooner, nor counts on from it for the next', async () => {
  takes = 7
  open(60)
  await wait(6.9)
  expect(boxes()).toEqual([4, 0])
  await wait(0.2)
  expect(boxes()).toEqual([0, 0])
  takes = 60
  await press('Live now')
  await countsFromHere()
})

it('counts again when another time is chosen while it is still loading', async () => {
  open(60)
  await wait(20)
  for (const other of ['Live now', 'This quake']) {
    await press(other)
    await countsFromHere()
  }
})

it('counts again when the reader comes back to the page, which does not ask while it is hidden', async () => {
  const state = vi.spyOn(document, 'visibilityState', 'get')
  function turn(to: DocumentVisibilityState) {
    state.mockReturnValue(to)
    document.dispatchEvent(new Event('visibilitychange'))
    return nextTick()
  }
  open(2) // live from the start
  await wait(3)
  await turn('hidden')
  await wait(60)
  await turn('visible')
  await countsFromHere()
})
