// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, type App } from 'vue'
import StationNote from '~/components/map/StationNote.vue'
import type { StationPin } from '~/composables/useMapOverlay'
import { useStationHistory } from '~/composables/useStationHistory'

const navigateTo = vi.fn()
let app: App
function note(code: string) {
  const pin: StationPin = { code, title: `Here (${code})`, detail: 'Recorded, shaking visible', lat: -5.0142, lon: 119.7517, reach: '', recorded: true, tone: 'none' }
  app = createApp(() => h(StationNote, { pin }))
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
  const box = note('II.KAPI')
  expect(box.querySelector('button')).toBeNull()
  expect(box.querySelector('strong')!.lang).toBe('')
  expect([...box.querySelectorAll('strong, p')].map(e => e.textContent)).toEqual(['Here (II.KAPI)', 'Recorded, shaking visible', '5.0142° S, 119.7517° E'])
  useStationHistory().openStation('II.KAPI') // as a click on its pin does
  expect(navigateTo).not.toHaveBeenCalled()
})
