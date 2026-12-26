// @vitest-environment happy-dom
/* The Stations tab when the list of stations does not load at first. */
import type { QuakeDetail } from '~/types/api'
import { readFileSync } from 'node:fs'
import { TooltipProvider } from 'reka-ui'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, type App } from 'vue'
import StationsTab from '~/components/detail/StationsTab.vue'

const read = (name: string) => readFileSync(`test/fixtures/${name}.json`, 'utf8')
const detail = JSON.parse(read('quake-bmg2026yrvr')) as QuakeDetail
let app: App
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('has a button that loads it again', async () => {
  let [answer, fail] = [(_: Response) => {}, () => {}]
  vi.stubGlobal('fetch', (url: string) => new Promise((resolve, reject) => {
    // the recorded times stay on their way: the list does not wait for them
    if (url.endsWith('/v1/stations')) [answer, fail] = [resolve, () => reject(new TypeError('failed'))]
  }))
  vi.stubGlobal('useRoute', () => ({ params: { id: 'q' } }))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const says = (words: string) => vi.waitFor(() => expect(document.body.textContent).toContain(words))
  const button = () => document.querySelector<HTMLElement>('[role="alert"] button')

  app = createApp(() => h(TooltipProvider, () => h(StationsTab, { detail })))
  app.mount(document.body.appendChild(document.createElement('div')))
  await says('Loading stations')
  fail()
  await says('Stations unavailable')
  expect(button()!.textContent).toBe('Try again')
  button()!.click()
  await says('Loading stations')
  expect(button()).toBeNull()
  answer(new Response(read('stations')))
  await says('expected first')
  expect(document.body.textContent).not.toMatch(/Loading stations|unavailable/)
})
