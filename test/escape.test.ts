// @vitest-environment happy-dom
/* Escape on the real pages and the real panel: one press, one step, the topmost thing first. */
import type { Quake, StationHistory } from '~/types/api'
import { NuxtLink } from '#components'
import { TooltipProvider } from 'reka-ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, type App } from 'vue'
import { createMemoryHistory, createRouter, RouterView, useRoute, type Router } from 'vue-router'

const quake = (id: string, place: string): Quake => ({
  id, bmgId: id, wibIds: [], time: new Date(Date.now() - 3600e3).toISOString(), lat: -8, lon: 120, depth: 10, mag: 4.2, place, placeLang: 'en',
  reviewed: true, phases: 20, felt: null, tsunami: null, firstSeen: '', updatedAt: '',
})
const QUAKES = [quake('one', 'Savu Sea'), quake('two', 'Banda Sea'), quake('three', 'Sunda Strait')]
const HISTORY: StationHistory = {
  generatedAt: '', quakes: [{ id: 'old', time: QUAKES[0]!.time, mag: 5, depth: 10, place: 'Bali', placeLang: 'en', open: true }],
  stations: { AAA: { name: 'Sabu, NTT', lat: -9, lon: 121, readings: [{ quake: 0, mmi: 4, pga: 10, km: 50 }] } },
}
const ANSWERS: Record<string, unknown> = {
  '/v1/quakes': { seq: 1, generatedAt: '', quakes: QUAKES, source: { state: 'ok', lastOkAt: null } },
  '/v1/station-history': HISTORY,
  '/v1/stations': { stations: [] },
  '/v1/tsunamis': { generatedAt: '', events: [] },
}
const detail = (id: string) => ({ quake: QUAKES.find(q => q.id === id), alerts: [], revisions: [], felt: [], shaking: [], focal: null, tensor: null, images: [], narrativeHtml: null })

let router: Router
let app: App
let note = false
const drawing = vi.fn()

const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise(done => setTimeout(done, 5))
}
/** Returns whether somebody used it. */
async function escape(init: KeyboardEventInit = {}, on: Element = document.activeElement ?? document.body) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init })
  on.dispatchEvent(event)
  await settle()
  return event.defaultPrevented
}
const at = () => router.currentRoute.value.fullPath
const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)

beforeEach(async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const { pathname } = new URL(url)
    if (pathname.endsWith('/arrivals')) return new Response(JSON.stringify({ state: 'none', gfzId: null, picks: [] }))
    return new Response(JSON.stringify(ANSWERS[pathname] ?? detail(pathname.split('/')[3]!)))
  })
  vi.stubGlobal('WebSocket', class { addEventListener() {} close() {} })
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('useRoute', useRoute)
  vi.stubGlobal('useRouter', () => router)
  vi.stubGlobal('useHead', () => {})
  vi.stubGlobal('definePageMeta', () => {})
  vi.stubGlobal('useColorMode', () => ({ preference: 'dark', value: 'dark' }))
  vi.stubGlobal('navigateTo', (to: string, how?: { replace?: boolean }) => (how?.replace ? router.replace(to) : router.push(to)))

  const { startQuakes } = await import('~/composables/useQuakes')
  const { useAreaAlert } = await import('~/composables/useAreaAlert')
  const { onEscape } = await import('~/lib/escape')
  const AreaAlertCard = (await import('~/components/alert/AreaAlertCard.vue')).default
  const LayersMenu = (await import('~/components/map/LayersMenu.vue')).default
  // loaded beforehand, so that `settle` never waits for a module
  await import('~/components/map/LayersPanel.vue')
  await Promise.all(Object.values(import.meta.glob('../app/components/detail/*Tab.vue')).map(load => load()))
  const [Live, QuakePage, Tsunamis, TsunamiPage] = (await Promise.all([
    import('~/pages/index.vue'), import('~/pages/quake/[id]/[[tab]].vue'), import('~/pages/tsunami/index.vue'), import('~/pages/tsunami/[id].vue'),
  ])).map(page => page.default)
  startQuakes()

  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Live! },
      { path: '/quake/:id/:tab?', component: QuakePage! },
      { path: '/tsunami', component: Tsunamis! },
      { path: '/tsunami/:id', component: TsunamiPage! },
    ],
  })
  const { editing } = useAreaAlert()
  /** Stands in for the map, which needs WebGL. */
  const MapNote = defineComponent(() => {
    onEscape('over', () => {
      const was = note
      note = false
      return was
    })
    return () => null
  })
  app = createApp(defineComponent(() => () => h(TooltipProvider, null, () => [h(MapNote), h(LayersMenu), h(RouterView), editing.value ? h(AreaAlertCard) : null])))
  app.component('NuxtLink', NuxtLink)
  app.use(router)
  document.body.innerHTML = '<div id="app"></div>'
})
async function open(path: string) {
  await router.push(path)
  app.mount('#app')
  await settle()
}
afterEach(() => {
  app.unmount()
  vi.unstubAllGlobals()
})

describe('back', () => {
  it('leaves a quake from any tab, opened directly or not, and never goes further', async () => {
    await open('/quake/two/fault')
    await router.replace('/quake/two/updates')
    await settle()
    expect(await escape()).toBe(true)
    expect(at()).toBe('/')
    expect(await escape()).toBe(false)
    expect(at()).toBe('/')
  })

  it('goes where the arrow goes', async () => {
    await open('/quake/two/overview')
    expect(find('a[aria-label="Back (Esc)"]')?.getAttribute('href')).toBe('/')
    await router.push('/tsunami/123')
    await settle()
    const arrow = find('a[aria-label="Back (Esc)"]')?.getAttribute('href')
    await escape()
    expect(at()).toBe(arrow)
    expect(at()).toBe('/tsunami')
    expect(await escape()).toBe(false)
  })

  it('puts the focus on the row the reader came from, and the list where it was', async () => {
    await open('/')
    find('.scroller')!.scrollTop = 120
    await router.push('/quake/two')
    await settle()
    await escape()
    expect(document.activeElement?.getAttribute('href')).toBe('/quake/two')
    expect(find('.scroller')!.scrollTop).toBe(120)
  })

  it('leaves nothing listening', async () => {
    const gone = new Set<unknown>()
    const heard: unknown[] = []
    for (const target of [window, document]) {
      const { addEventListener: add, removeEventListener: remove } = target
      vi.spyOn(target, 'addEventListener').mockImplementation(function (this: unknown, ...a: unknown[]) { if (a[0] === 'keydown') heard.push(a[1]); (add as (...a: unknown[]) => void).apply(target, a) } as never)
      vi.spyOn(target, 'removeEventListener').mockImplementation(function (this: unknown, ...a: unknown[]) { if (a[0] === 'keydown') gone.add(a[1]); (remove as (...a: unknown[]) => void).apply(target, a) } as never)
    }
    await open('/quake/two/stations?station=AAA')
    expect(heard.length).toBeGreaterThan(0)
    app.unmount()
    expect(heard.filter(h => !gone.has(h))).toEqual([])
    const push = vi.spyOn(router, 'push')
    expect(await escape()).toBe(false)
    expect(push).not.toHaveBeenCalled()
    vi.restoreAllMocks()
    app = createApp({}) // for afterEach
  })
})

describe('one press, one step', () => {
  it('unwinds popover, note, drawing, card, tall panel, station and quake in that order', async () => {
    await open('/quake/two/stations?station=AAA')
    const handle = find('.sheet > button')!
    const { useAreaAlert } = await import('~/composables/useAreaAlert')
    const { editing } = useAreaAlert()
    const { useMapHandle } = await import('~/composables/useMapHandle')
    useMapHandle().value = {
      setArea() {},
      drawBox: (signal: AbortSignal) => new Promise(resolve => signal.addEventListener('abort', () => { drawing(); resolve(null) })),
    } as never
    handle.click()
    editing.value = true
    await settle();
    [...document.querySelectorAll('button')].find(b => b.textContent?.includes('Draw a box'))!.click()
    note = true
    find('[aria-label="Map layers"]')!.click()
    await settle()

    const state = () => ({ popover: find('[data-dismissable-layer]') !== null, note, drawing: drawing.mock.calls.length === 0, card: editing.value, tall: find('.sheet')!.dataset.tall === 'true', station: at().includes('station=AAA'), quake: at().startsWith('/quake/two') })
    const all = ['popover', 'note', 'drawing', 'card', 'tall', 'station', 'quake'] as const
    expect(state()).toEqual(Object.fromEntries(all.map(k => [k, true])))
    for (const [i] of all.entries()) {
      await escape()
      expect(state(), `after press ${i + 1}`).toEqual(Object.fromEntries(all.map((k, j) => [k, j > i])))
    }
    expect(at()).toBe('/')
  })

  it('clears the search, then leaves the field', async () => {
    await open('/')
    const field = find<HTMLInputElement>('input[type=search]')!
    field.focus()
    field.value = 'savu'
    field.dispatchEvent(new Event('input'))
    await nextTick()
    expect(find('.sheet')!.dataset.tall).toBe('true') // out from under the keyboard
    await escape()
    expect(field.value).toBe('')
    expect(document.activeElement).toBe(field)
    await escape()
    expect(document.activeElement).not.toBe(field)
    await escape()
    expect(find('.sheet')!.dataset.tall).toBe('false')
    expect(await escape()).toBe(false)
  })

  it('hides the words at an icon before anything else', async () => {
    await open('/quake/two/overview')
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    find('a[aria-label="Back (Esc)"]')!.focus()
    await settle()
    expect(document.querySelector('[role=tooltip]')?.textContent).toBe('Back (Esc)')
    await escape()
    expect(document.querySelector('[role=tooltip]')).toBeNull()
    expect(at()).toBe('/quake/two/overview')
    await escape()
    expect(at()).toBe('/')
  })

  it('is left alone while composing, held down, or used by something else', async () => {
    await open('/quake/two/overview')
    await escape({ isComposing: true })
    await escape({ repeat: true })
    const button = document.createElement('button')
    button.addEventListener('keydown', e => e.preventDefault())
    document.body.append(button)
    await escape({}, button)
    expect(at()).toBe('/quake/two/overview')
  })
})
