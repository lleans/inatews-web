// @vitest-environment happy-dom
import type { QuakeDetail, TsunamiGauge } from '~/types/api'
import { NuxtLink } from '#components'
import { readFileSync } from 'node:fs'
import { TooltipProvider } from 'reka-ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type App, type VNode } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import FeltScale from '~/components/detail/overview/FeltScale.vue'
import StrongestList from '~/components/detail/shaking/StrongestList.vue'
import ListRow from '~/components/ListRow.vue'
import GaugeList from '~/components/tsunami/GaugeList.vue'
import { gaugeKey } from '~/lib/tsunami/events'

let app: App
function mount(render: () => VNode) {
  app = createApp(() => h(TooltipProvider, () => render()))
  app.component('NuxtLink', NuxtLink)
  app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)', component: {} }] }))
  app.mount(document.body.appendChild(document.createElement('div')))
}
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})
const button = () => document.querySelector('button')!

describe('a row of a list', () => {
  const PARTS = { title: () => 'Bulukumba', description: () => '05:58 WIB', middle: () => h('i'), end: () => '0.54 m', footer: () => h('a', { href: '#map' }, 'Map') }

  it('is one button, and holds a link of its own beside it, not in it', () => {
    const choose = vi.fn()
    mount(() => h(ListRow, { onClick: choose }, PARTS))
    const link = document.querySelector('a')!
    expect(button().textContent).toBe('Bulukumba05:58 WIB0.54 m')
    expect(button().contains(link)).toBe(false)
    expect(button().parentElement!.contains(link)).toBe(true)
    link.click()
    expect(choose).not.toHaveBeenCalled()
    button().click()
    expect(choose).toHaveBeenCalledOnce()
  })
  it('says whether it is chosen, in a list where one can be', () => {
    mount(() => h('div', [{ chosen: true }, { chosen: false }, {}].map(state => h(ListRow, state, PARTS))))
    expect([...document.querySelectorAll('button')].map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', null])
  })
  it('is a link or a plain row where the list wants one', () => {
    mount(() => h('div', [h(ListRow, { as: NuxtLink, to: '/quake/1' }, { title: () => 'Savu Sea' }), h(ListRow, { as: 'div' }, { title: () => 'This quake' })]))
    const link = document.querySelector('a')!
    expect([link.getAttribute('href'), link.textContent, link.getAttribute('type')]).toEqual(['/quake/1', 'Savu Sea', null])
    expect(button()).toBeNull()
  })
})

describe('the list of gauges', () => {
  const gauge = (name: string, lat: number, lon: number, height: number): TsunamiGauge => ({ name, lat, lon, height, at: '2026-08-14T22:58:00Z' })
  const GAUGES = [gauge('MAUROLE', -8.5, 121.81, 0.94), gauge('BULUKUMBA', -5.54, 120.21, 0.54)]
  const [maurole, bulukumba] = GAUGES.map(gaugeKey) as [string, string]

  it('shows where the chosen gauge stands, in its own row', async () => {
    const chosen = ref(bulukumba)
    mount(() => h(GaugeList, { gauges: GAUGES, reported: new Set([maurole, bulukumba]), chosen: chosen.value, pointed: null, onChoose: (key: string) => { chosen.value = key } }))
    const rows = () => [...document.querySelectorAll('li')]
    const link = (row: number) => rows()[row]!.querySelector('a')
    expect(link(0)).toBeNull()
    expect(link(1)!.textContent).toBe('5.54° S, 120.21° E')
    expect(link(1)!.closest('button')).toBeNull()
    // the button and the coordinates share one box, whose padding holds both
    expect(link(1)!.parentElement!.parentElement).toBe(rows()[1]!.querySelector('button')!.parentElement)

    rows()[0]!.querySelector('button')!.click()
    await nextTick()
    expect(link(0)!.textContent).toBe('8.50° S, 121.81° E')
    expect(link(1)).toBeNull()
    expect(rows().map(r => r.querySelector('button')!.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
  })
})

describe('the lists of a quake', () => {
  const detail = JSON.parse(readFileSync('test/fixtures/quake-20261208080640.json', 'utf8')) as QuakeDetail

  it('points at the station of a reading, and opens it', async () => {
    const navigateTo = vi.fn()
    vi.stubGlobal('navigateTo', navigateTo)
    vi.stubGlobal('useRouter', () => ({ currentRoute: { value: { path: '/quake/q/shaking' } } }))
    const active = ref<string | null>(null)
    mount(() => h(StrongestList, { 'shaking': detail.shaking, 'active': active.value, 'onUpdate:active': (code: string | null) => { active.value = code } }))
    const second = document.querySelectorAll('button')[1]!
    for (const [here, away] of [['pointerenter', 'pointerleave'], ['focus', 'blur']] as const) {
      second.dispatchEvent(new Event(here))
      expect(active.value, here).toBe('JSBFM')
      second.dispatchEvent(new Event(away))
      expect(active.value, away).toBeNull()
    }
    second.click()
    expect(navigateTo).toHaveBeenCalledExactlyOnceWith({ path: '/quake/q/shaking', query: { station: 'JSBFM' } })
  })

  it('names all places of a level and says what it feels like, one level at a time', async () => {
    vi.stubGlobal('useRoute', () => ({ params: { id: 'q' } }))
    mount(() => h(FeltScale, { detail }))
    const rows = () => [...document.querySelectorAll<HTMLElement>('li button')]
    const seen = () => rows().map(r => [r.getAttribute('aria-expanded'), detail.felt[0]!.places.every(p => r.textContent!.includes(p)), r.textContent!.includes('Up to: ')])
    async function press(row: number) {
      rows()[row]!.click()
      await nextTick()
    }
    expect(seen()).toEqual([['false', false, false], ['false', false, false]])
    await press(0)
    expect(seen()).toEqual([['true', true, false], ['false', false, false]])
    await press(1)
    expect(seen()).toEqual([['false', false, false], ['true', false, true]])
    await press(1)
    expect(seen()).toEqual([['false', false, false], ['false', false, false]])
  })
})
