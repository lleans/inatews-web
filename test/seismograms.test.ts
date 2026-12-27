// @vitest-environment happy-dom
/* The seismograms on the page: before any recording has come, and when one does not exist. */
import type { QuakeDetail } from '~/types/api'
import { NuxtLink } from '#components'
import { readFileSync } from 'node:fs'
import { TooltipProvider } from 'reka-ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, ref, type App, type VNode } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import Seismograph from '~/components/detail/overview/Seismograph.vue'
import SeismogramsTab from '~/components/detail/SeismogramsTab.vue'
import { useMapOverlay } from '~/composables/useMapOverlay'

const detail = JSON.parse(readFileSync('test/fixtures/quake-bmg2026yrvr.json', 'utf8')) as QuakeDetail
const seismographs = detail.seismographs!
let app: App
/** For each station that a recording was asked of: answers that there is none. */
let asked: Record<string, () => void>
function mount(render: () => VNode) {
  app = createApp(() => h(TooltipProvider, () => render()))
  app.component('NuxtLink', NuxtLink)
  app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)', component: {} }] }))
  app.mount(document.body.appendChild(document.createElement('div')))
}
beforeEach(() => {
  asked = {}
  vi.stubGlobal('fetch', (url: string, { signal }: RequestInit) => new Promise((resolve, reject) => {
    const station = new URL(url).searchParams.get('sta') // the others go to our API
    if (station) asked[station] = () => resolve(new Response(null, { status: 404 }))
    signal?.addEventListener('abort', () => reject(signal.reason))
  }))
  vi.stubGlobal('useRoute', () => ({ params: { id: 'q' } }))
})
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})
/** The words of each station: its name, then the lines under it with the distance. */
const stations = (within = '') => [...document.querySelectorAll(`${within} h3`)].map(name => [name.textContent!, name.parentElement!.parentElement!.parentElement!.textContent!.replace(name.textContent!, '').trim()])
const pins = () => useMapOverlay().stations.value!.map(p => [p.code, p.detail, p.recorded])

it('names the nearest recording, and above the traces the nearer stations without a public one', () => {
  mount(() => h(SeismogramsTab, { detail }))
  expect(document.querySelector('dd')!.textContent).toBe('Kappang')
  expect(stations().slice(0, 4)).toEqual([
    ['Umalulu, Sumba Timur', 'No public data79 km'], ['Sabu Nusa Tenggara Timur Indonesia', 'No public data94 km'], ['Baing Waingapu NTT', 'No public data99 km'],
    ['Kappang, Sulawesi, Indonesia', '5.014° S, 119.752° E300 m elevation560 km'],
  ])
  expect(stations('[role=group]')).toEqual(stations().slice(3)) // the others stand above the time axis
  expect(document.querySelector('[aria-label^=Traces]')!.previousElementSibling!.textContent).toBe(stations().slice(0, 3).flat().join('')) // with nothing else
  expect(stations('[role=group]')).toHaveLength(4)
  expect([...document.querySelectorAll('h3 [lang=id]')].map(e => e.textContent)).toEqual(stations().slice(0, 3).map(([name]) => name)) // the open ones have English names
  const [kappang, , , , umalulu] = useMapOverlay().stations.value!
  expect([kappang!.elevation, umalulu!.elevation]).toEqual([300, undefined])
  expect(pins().slice(3)).toEqual([['AU.KNRA', 'Loading', false], ...['UMSSI', 'SBNI', 'BASI'].map(code => [code, 'No public data', false])])
  expect(Object.keys(asked)).toEqual(['KAPI', 'AUBRM', 'FITZ']) // at most three at once
})

it('moves a station that has nothing for this time up to those, names the next one nearest and adds one below', async () => {
  const [umalulu, , , ...open] = seismographs.stations
  mount(() => h(SeismogramsTab, { detail: { ...detail, seismographs: { ...seismographs, stations: [umalulu!, ...open] } } }))
  asked.KAPI!()
  await vi.waitFor(() => expect(stations()).toHaveLength(6))
  expect(stations().slice(0, 2)).toEqual([['Umalulu, Sumba Timur', 'No public data79 km'], ['Kappang, Sulawesi, Indonesia', 'No data for this time560 km']])
  expect(stations('[role=group]').map(([name]) => name)).toEqual(['Broome Senior High School', 'Fitzroy Crossing', 'Kununurra, WA', 'Darwin High School'])
  expect(document.querySelector('dd')!.textContent).toBe('Broome Senior High School')
  expect(pins().slice(4)).toEqual([['UMSSI', 'No public data', false], ['II.KAPI', 'No data for this time', false]])
})

it.each([undefined, { stations: [], networks: {} }])('says so when the service has no list of stations yet, and shows them once it has', async (none) => {
  const late = ref<QuakeDetail>({ ...detail, seismographs: none })
  mount(() => h(SeismogramsTab, { detail: late.value }))
  expect(document.body.textContent!.trim()).toBe('Seismographs unavailable')
  expect(asked).toEqual({})
  late.value = detail
  await vi.waitFor(() => expect(stations()).toHaveLength(7))
  expect(Object.keys(asked)).toHaveLength(3)
})

it('credits the networks of the recordings on show, and who knows where BMKG’s stations stand', () => {
  mount(() => h(SeismogramsTab, { detail }))
  const links = [...document.querySelectorAll<HTMLAnchorElement>('details li a')].map(a => [a.parentElement!.textContent!.trim(), a.href])
  expect(links).toEqual([
    ['Recordings: EarthScope', 'https://service.earthscope.org/'],
    ['Network AU: Australian National Seismograph Network', 'https://doi.org/10.26186/144675'],
    ['Network II: Global Seismograph Network - II', 'https://doi.org/10.7914/SN/II'],
    ['Network S1: Australian Seismometers in Schools', 'https://doi.org/10.7914/SN/S1'],
    ['Some station positions: International Seismological Centre (2026), International Seismograph Station Registry (IR)', 'https://doi.org/10.31905/EL3FQQ40'],
  ])
})

it('is all one way to the tab on the Overview, but for a link of its own', () => {
  mount(() => h(Seismograph, { detail, paused: false }))
  const [tab, place, ...more] = document.querySelectorAll('a')
  expect([tab!.getAttribute('href'), place!.textContent, more]).toEqual(['/quake/q/seismograms', '5.014° S, 119.752° E', []])
  expect(document.querySelector('button')).toBeNull()
  expect([...document.querySelectorAll('[inert]')].map(e => e.textContent)).toEqual(['Loading…'])
})
