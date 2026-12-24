// @vitest-environment happy-dom
import type { Map } from 'maplibre-gl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import type { TsunamiEvent, TsunamiGauge } from '~/types/api'
import { useEventMap } from '~/components/tsunami/useEventMap'
import { useMapHandle } from '~/composables/useMapHandle'
import { useMapOverlay } from '~/composables/useMapOverlay'
import { gaugeKey } from '~/lib/tsunami/events'
import { createGaugeMarks, type GaugeView, type MapGauge } from '~/lib/tsunami/gaugeMarks'
import { recordingOf } from '~/lib/tsunami/gauges'
import type { QuakeMapHandle } from '~/lib/map/quakeMap'

vi.mock('maplibre-gl', () => ({
  Marker: class {
    at: [number, number] = [0, 0]
    constructor(private options: { element: HTMLElement }) {}
    setLngLat(at: [number, number]) { this.at = at; return this }
    getLngLat() { return this.at }
    addTo(map: Map) { map.getContainer().append(this.options.element); return this }
    remove() { this.options.element.remove() }
  },
}))
const layers = vi.hoisted(() => ({ sees: vi.fn((_: string) => true), setGauges: vi.fn(), setLine: vi.fn(), setLayer: vi.fn(), setTheme: vi.fn(), setFront: vi.fn(), setLines: vi.fn(), setClock: vi.fn(), remove: vi.fn(), drawn: async () => {} }))
vi.mock('~/lib/tsunami/mapLayers', () => ({ createTsunamiLayers: () => layers }))
vi.mock('~/lib/tsunami/layers', () => ({ loadFront: vi.fn(async () => { throw new Error('none') }), loadLayer: vi.fn(async () => null), loadAround: vi.fn(async () => null), stopLayers: vi.fn() }))
vi.mock('~/components/tsunami/TsunamiKey.vue', () => ({ default: {} }))
vi.mock('~/components/tsunami/TsunamiOptions.vue', () => ({ default: {} }))

const gauge = (name: string, lat: number, lon: number, height: number): TsunamiGauge => ({ name, lat, lon, height, at: '2026-08-14T22:58:00.000Z' })
// August: none of BMKG's gauges is open, and Lembar on Lombok is the nearest that is
const MAUROLE = gauge('MAUROLE-ENDE', -8.5, 121.81, 0.94)
const BULUKUMBA = gauge('BULUKUMBA', -5.54, 120.21, 0.54)
const ENDS = [gauge('DOMPU', -8.3, 118.38, 0.17), gauge('BAKALANG-ALOR', -8.26, 124.23, 0.14)]
const AUGUST = { id: 'a', state: 'ended', time: '2026-08-14T21:58:24.000Z', lat: -8.41, lon: 121.39, mag: 7.7, messages: [] } as unknown as TsunamiEvent

describe('marks on the map', () => {
  let marks: ReturnType<typeof createGaugeMarks>
  const container = document.createElement('div')
  Object.defineProperties(container, { clientWidth: { value: 800 }, clientHeight: { value: 600 } })
  /** One degree is ten pixels; the panel covers what lies right of 500. */
  const map = { getContainer: () => container, getPadding: () => ({ top: 60, right: 300, bottom: 70, left: 16 }), project: ([x, y]: [number, number]) => ({ x: x * 10, y: y * 10 }), on: vi.fn(), off: vi.fn() } as unknown as Map
  const place = (key: string, x: number, y: number, height: number | null): MapGauge => ({ key, lon: x / 10, lat: y / 10, height, name: `${key} · 05:58` })
  const view = (more: Partial<GaugeView>): GaugeView => ({ gauges: [place('near', 200, 200, 0.5), place('ring', 100, 300, null), place('off', 700, 200, 0.3)], reported: new Set(), chosen: null, pointed: null, named: null, quake: null, ...more })
  const node = (key: string) => [...container.querySelectorAll<HTMLElement>('.gauge-mark')].find(n => n.textContent!.includes(key))!
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ measureText: (t: string) => ({ width: t.length * 7 }) } as never)
    marks = createGaugeMarks(map, vi.fn(), vi.fn(), vi.fn())
  })
  afterEach(() => { marks.remove(); vi.restoreAllMocks() })

  it('names a gauge that has not measured yet, as a dot without water', () => {
    marks.set(view({}))
    expect(node('near').dataset).toMatchObject({ as: 'waiting', named: 'false' })
    for (const how of ['pointed', 'named'] as const) {
      marks.set(view({ [how]: 'near' }))
      expect(node('near').dataset).toMatchObject({ as: 'waiting', named: 'true' })
      expect(node('near').style.getPropertyValue('--part')).toBe('0px')
    }
  })
  it('never gives a gauge that only has a recording a height', () => {
    marks.set(view({ reported: new Set(['near', 'ring']), pointed: 'ring' }))
    expect(node('ring').dataset).toMatchObject({ as: 'recording', named: 'true' })
    expect(node('ring').querySelector('.gauge-chip')!.textContent).toBe('')
    expect(node('near').dataset.as).toBe('chip')
  })
  it('knows which gauges the panel covers', () => {
    marks.set(view({ pointed: 'off' }))
    expect(['near', 'off', 'gone'].map(marks.sees)).toEqual([true, false, false])
    expect(node('off').dataset).toMatchObject({ as: 'hidden', named: 'false' })
  })
  it('shows a height that BMKG has corrected', () => {
    marks.set(view({ reported: new Set(['near']) }))
    marks.set(view({ reported: new Set(['near']), gauges: [place('near', 200, 200, 0.8)] }))
    expect([...container.querySelectorAll('.gauge-chip')].map(n => n.textContent)).toEqual(['0.80 m'])
  })
})

describe('going to a gauge out of sight', () => {
  let scope: EffectScope
  const showFrame = vi.fn()
  const map = { isMoving: () => false }
  async function open(gauges = [MAUROLE, BULUKUMBA, ...ENDS], event = AUGUST) {
    const chosen = ref<string | null>(null)
    useMapHandle().value = { showFrame, map } as unknown as QuakeMapHandle
    scope = effectScope()
    const made = scope.run(() => useEventMap(shallowRef(event), shallowRef(null), ref(gauges), chosen, shallowRef(recordingOf(event, gauges, null))))!
    await vi.dynamicImportSettled()
    return { chosen, ...made }
  }
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('useColorMode', () => ({ value: 'dark' }))
    showFrame.mockClear()
    layers.setLine.mockClear()
    layers.sees.mockReturnValue(true)
  })
  afterEach(() => { scope.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })

  it('goes once back to the whole event, after a moment, for pointing and for a tap', async () => {
    layers.sees.mockReturnValue(false)
    const { pointed, choose } = await open()
    pointed.value = gaugeKey(BULUKUMBA)
    await vi.advanceTimersByTimeAsync(200)
    expect(showFrame).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(showFrame).toHaveBeenCalledTimes(1)
    pointed.value = null
    await vi.advanceTimersByTimeAsync(1000)
    expect(showFrame).toHaveBeenCalledTimes(1)
    choose(gaugeKey(MAUROLE))
    await vi.advanceTimersByTimeAsync(300)
    expect(showFrame).toHaveBeenCalledTimes(2)
  })
  it('stays while the pointer runs down the list, and where the gauge is in sight', async () => {
    const { pointed } = await open()
    pointed.value = gaugeKey(BULUKUMBA)
    await vi.advanceTimersByTimeAsync(1000)
    layers.sees.mockReturnValue(false)
    for (const g of [MAUROLE, BULUKUMBA, MAUROLE]) {
      pointed.value = gaugeKey(g)
      await vi.advanceTimersByTimeAsync(100)
    }
    pointed.value = null
    await vi.advanceTimersByTimeAsync(1000)
    expect(showFrame).not.toHaveBeenCalled()
  })
  it('opens with the recording\'s gauge in view when it is near enough, and points at it without choosing it', async () => {
    const { page } = useMapOverlay()
    const { chosen, choose } = await open()
    expect(page.value!.frame).toContainEqual({ lat: -8.731, lon: 116.072 })
    choose('IOC lemba')
    await nextTick()
    expect(chosen.value).toBeNull()
    expect(layers.setLine).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Lembar harbour, Lombok', height: null }), AUGUST, false)
    scope.stop()
    await open([MAUROLE]) // the box of the event is so small that Lembar would shrink it badly
    expect(page.value!.frame).toHaveLength(2)
  })
})

describe('the recording', () => {
  it('is the chosen gauge\'s, else that of another of BMKG\'s, else the nearest there is', () => {
    const talengen = gauge('TALENGAN-SULUT', 3.59, 125.56, 0.75)
    const bitung = gauge('BITUNG', 1.45, 125.21, 0.29)
    expect(recordingOf(AUGUST, [talengen, bitung], bitung)).toMatchObject({ own: true, name: 'Bitung', key: gaugeKey(bitung) })
    expect(recordingOf(AUGUST, [MAUROLE, talengen], MAUROLE)).toMatchObject({ own: true, key: gaugeKey(talengen) })
    const far = recordingOf(AUGUST, [MAUROLE], MAUROLE)
    expect(far).toMatchObject({ own: false, name: 'Lembar harbour, Lombok' })
    expect(Math.round(far.km)).toBe(586)
  })
})
