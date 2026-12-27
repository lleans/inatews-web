// @vitest-environment happy-dom
import { TooltipProvider } from 'reka-ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import StationHistory from '~/components/detail/StationHistory.vue'
import StationNote from '~/components/map/StationNote.vue'
import { LOWER } from '~/components/panel'
import { useMapOverlay, type StationPin } from '~/composables/useMapOverlay'
import { useStationHistory } from '~/composables/useStationHistory'

const navigateTo = vi.fn()
let app: App
const pin = (code: string, more = {}): StationPin => ({ code, title: `Here (${code})`, detail: 'Recorded, shaking visible', lat: -5.0142, lon: 119.7517, reach: '', recorded: true, tone: 'none', ...more })
function note(code: string, more = {}) {
  app = createApp(() => h(StationNote, { pin: pin(code, more) }))
  const box = document.createElement('div')
  app.mount(box)
  return box
}
beforeEach(() => {
  vi.stubGlobal('navigateTo', navigateTo)
  vi.stubGlobal('useRouter', () => ({ currentRoute: { value: { path: '/quake/q/seismograms' } } }))
})
afterEach(() => {
  app.unmount()
  navigateTo.mockClear()
  vi.unstubAllGlobals()
})

it('opens a station of BMKG, whose names are Indonesian', () => {
  const box = note('RNFM')
  expect(box.querySelector('strong')!.lang).toBe('id')
  box.querySelector('button')!.click()
  expect(navigateTo).toHaveBeenCalledExactlyOnceWith({ path: '/quake/q/seismograms', query: { station: 'RNFM' } })
})

it('has nothing to open at a station that only recorded: BMKG publishes no history of it', () => {
  const box = note('II.KAPI', { elevation: 300 })
  expect(box.querySelector('button')).toBeNull()
  expect(box.querySelector('strong')!.lang).toBe('')
  expect([...box.querySelectorAll('strong, p')].map(e => e.textContent)).toEqual(['Here (II.KAPI)', 'Recorded, shaking visible', '5.0142° S, 119.7517° E300 m elevation'])
  useStationHistory().openStation('II.KAPI') // as a click on its pin does
  expect(navigateTo).not.toHaveBeenCalled()
})

it('says that a doubtful place is uncertain, not where it is or how high, and so does the history of that station', async () => {
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  const { history } = useStationHistory()
  const box = document.createElement('div')
  app = createApp(() => h(TooltipProvider, () => [h('div', h(StationNote, { pin: pin('RTJN') })), h('div', h(StationHistory, { code: 'RTJN', quakeId: 'q', from: 'Stations' }))]))
  app.provide(LOWER, () => false).mount(box)
  for (const doubtful of [undefined, true] as const) {
    history.value = { generatedAt: '', quakes: [], stations: { RTJN: { name: 'Kantor BPBD Kota Probolinggo', lat: -7.55, lon: 112.23, elevation: 41, doubtful, readings: [] } } }
    await nextTick()
    const says = [...box.children].map(part => part.textContent!.match(/Position uncertain|[\d.]+° S|\d+ m elevation/g))
    expect(says).toEqual(doubtful ? [['Position uncertain'], ['Position uncertain']] : [['5.0142° S', '41 m elevation'], ['7.55° S', '41 m elevation']])
  }
})

it.each([
  [{ elevation: 123 }, [['5.0142° S', '123 m elevation'], ['5.014° S', '123 m elevation']]],
  [{ doubtful: true as const }, [['Position uncertain'], ['Position uncertain']]],
])('takes the place of a station without a history from its pin: %o', (known, words) => {
  vi.stubGlobal('fetch', () => new Promise(() => {}))
  useStationHistory().history.value = { generatedAt: '', quakes: [], stations: {} }
  useMapOverlay().stations.value = [pin('RNFM', known)]
  const box = document.createElement('div')
  app = createApp(() => h(TooltipProvider, () => [h('div', h(StationNote, { pin: useMapOverlay().stations.value![0]! })), h('div', h(StationHistory, { code: 'RNFM', quakeId: 'q', from: 'Stations' }))]))
  app.provide(LOWER, () => false).mount(box)
  expect([...box.children].map(part => part.textContent!.match(/Position uncertain|[\d.]+° S|\d+ m elevation/g))).toEqual(words)
})
