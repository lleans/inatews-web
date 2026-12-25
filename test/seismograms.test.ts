// @vitest-environment happy-dom
/* The seismograms on the page, before any recording has come. */
import type { QuakeDetail } from '~/types/api'
import { NuxtLink } from '#components'
import { readFileSync } from 'node:fs'
import { TooltipProvider } from 'reka-ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, type App, type VNode } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import Seismograph from '~/components/detail/overview/Seismograph.vue'
import SeismogramsTab from '~/components/detail/SeismogramsTab.vue'

const detail = JSON.parse(readFileSync('test/fixtures/quake-bmg2026yrvr.json', 'utf8')) as QuakeDetail
let app: App
function mount(render: () => VNode) {
  app = createApp(() => h(TooltipProvider, () => render()))
  app.component('NuxtLink', NuxtLink)
  app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)', component: {} }] }))
  app.mount(document.body.appendChild(document.createElement('div')))
}
beforeEach(() => {
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  vi.stubGlobal('useRoute', () => ({ params: { id: 'q' } }))
})
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})

it('does not call the names of the open stations Indonesian: they are English', () => {
  mount(() => h(SeismogramsTab, { detail }))
  expect(document.querySelector('dd')!.textContent).toBe('Kappang')
  expect(document.querySelector('[lang]')).toBeNull()
})

it('is all one way to the tab on the Overview, but for a link of its own', () => {
  mount(() => h(Seismograph, { quake: detail.quake, paused: false }))
  const [tab, place, ...more] = document.querySelectorAll('a')
  expect([tab!.getAttribute('href'), place!.textContent, more]).toEqual(['/quake/q/seismograms', '5.014° S, 119.752° E', []])
  expect(document.querySelector('button')).toBeNull()
  expect([...document.querySelectorAll('[inert]')].map(e => e.textContent)).toEqual(['Loading…'])
})
