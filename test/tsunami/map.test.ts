// @vitest-environment happy-dom
import type { Map } from 'maplibre-gl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, effectScope, nextTick, ref, shallowRef, watch, type EffectScope } from 'vue'
import type { TsunamiEvent, TsunamiGauge } from '~/types/api'
import TsunamiKey from '~/components/tsunami/TsunamiKey.vue'
import { useEventMap, useLayerSwitches } from '~/components/tsunami/useEventMap'
import { useMapHandle } from '~/composables/useMapHandle'
import { useMapOverlay } from '~/composables/useMapOverlay'
import { gaugeKey, type Step } from '~/lib/tsunami/events'
import { createGaugeMarks, type GaugeView, type MapGauge } from '~/lib/tsunami/gaugeMarks'
import { loadLevel, recordingOf } from '~/lib/tsunami/gauges'
import { loadLayer } from '~/lib/tsunami/layers'
import type { PlacedField } from '~/lib/tsunami/placed'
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
vi.mock('~/components/tsunami/TsunamiOptions.vue', () => ({ default: {} }))

const gauge = (name: string, lat: number, lon: number, height: number): TsunamiGauge => ({ name, lat, lon, height, at: '2026-08-14T22:58:00.000Z' })
// August: none of BMKG's gauges is open, and Lembar on Lombok is the nearest that is. The other two were for other events
const MAUROLE = gauge('MAUROLE-ENDE', -8.5, 121.81, 0.94)
const BULUKUMBA = gauge('BULUKUMBA', -5.54, 120.21, 0.54)
const ENDS = [gauge('DOMPU', -8.3, 118.38, 0.17), gauge('BAKALANG-ALOR', -8.26, 124.23, 0.14)]
const AUGUST = { id: 'a', state: 'ended', time: '2026-08-14T21:58:24.000Z', lat: -8.41, lon: 121.39, mag: 7.7, messages: [], openGauges: [
  { code: 'TBSSI', name: 'Talengen', lat: 3.59, lon: 125.567, sensors: ['rad'] }, { code: 'lemba', name: 'Lembar', lat: -8.731, lon: 116.072, sensors: ['rad', 'prs', 'ras'] }, { code: 'bitu', name: 'Bitung', lat: 1.439, lon: 125.19, sensors: ['rad', 'prs', 'ras'] },
] } as unknown as TsunamiEvent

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
  it('moves a gauge whose place BMKG has corrected', () => {
    marks.set(view({}))
    marks.set(view({ gauges: [place('near', 700, 200, 0.5)] }))
    expect(marks.sees('near')).toBe(false)
  })
})

describe('the map of an event', () => {
  let scope: EffectScope
  const showFrame = vi.fn()
  const map = { isMoving: () => false }
  async function open(gauges = [MAUROLE, BULUKUMBA, ...ENDS], event = AUGUST, step: Step | null = null) {
    const chosen = ref<string | null>(null)
    const known = ref(gauges)
    const read = shallowRef(step)
    useMapHandle().value = { showFrame, map } as unknown as QuakeMapHandle
    scope = effectScope()
    const made = scope.run(() => useEventMap(shallowRef(event), read, known, chosen, shallowRef(recordingOf(event, gauges, null))))!
    await vi.dynamicImportSettled()
    return { chosen, known, read, ...made }
  }
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('useColorMode', () => ({ value: 'dark' }))
    showFrame.mockClear()
    layers.setLine.mockClear()
    layers.sees.mockReturnValue(true)
  })
  afterEach(() => { scope.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })

  it('lights up the gauges that the message on screen knew, also one that BMKG has moved since', async () => {
    const step = { message: { wibId: '20260815054948' }, closing: false, zones: [], gauges: [{ ...MAUROLE, lat: -8.9 }] } as unknown as Step
    await open([MAUROLE, BULUKUMBA], AUGUST, step)
    const { gauges, reported } = layers.setGauges.mock.lastCall![0]
    expect(gauges.filter((g: MapGauge) => reported.has(g.key)).map((g: MapGauge) => g.name)).toEqual(['Maurole · 05:58'])
  })
  it('keeps the reader\'s choice when BMKG moves the gauge, and draws the line from its new place', async () => {
    const { choose, known } = await open()
    choose(gaugeKey(MAUROLE))
    await nextTick()
    known.value = [{ ...MAUROLE, lat: -8.6 }, BULUKUMBA]
    await nextTick()
    expect(layers.setLine).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Maurole · 05:58', lat: -8.6 }), AUGUST, false)
  })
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
    expect(layers.setLine).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Lembar', height: null }), AUGUST, false)
    scope.stop()
    await open([MAUROLE]) // the box of the event is so small that Lembar would shrink it badly
    expect(page.value!.frame).toHaveLength(2)
  })

  describe('that BMKG uploads some seconds after its message', () => {
    const { on, state } = useLayerSwitches()
    const sent = (wibId: string) => ({ message: { wibId, sentAt: new Date().toISOString() }, closing: false, zones: [], gauges: [] }) as unknown as Step
    const [BEFORE, LATE] = [1, 2].map(perDegree => ({ field: { cut: false }, frame: { perDegree } }) as PlacedField) as [PlacedField, PlacedField]
    let there: boolean
    /** The reader sees the map of a message when the next one comes, whose map is not there yet. */
    async function hear() {
      const made = await open(ENDS, AUGUST, sent('before'))
      expect(layers.setLayer).toHaveBeenLastCalledWith('height', BEFORE)
      made.read.value = sent('now')
      await vi.advanceTimersByTimeAsync(0)
      return made
    }
    beforeEach(() => {
      there = false
      vi.mocked(loadLayer).mockImplementation(async (_, { wibId }) => {
        if (wibId === 'now' && !there) throw new Error('BMKG has no such picture')
        return wibId === 'now' ? LATE : BEFORE
      })
    })
    afterEach(() => { vi.mocked(loadLayer).mockImplementation(async () => null) })

    it('is asked for again, and the one of the message before does not stay meanwhile', async () => {
      await hear()
      expect(layers.setLayer).toHaveBeenLastCalledWith('height', null)
      expect(state.height).toBe('waiting')
      there = true
      await vi.advanceTimersByTimeAsync(3000)
      expect(layers.setLayer).toHaveBeenLastCalledWith('height', LATE)
      expect(state.height).toBe('shown')
    })
    it('is still waited for when the list of messages comes anew', async () => {
      const { read } = await hear()
      const states: string[] = []
      scope.run(() => watch(() => state.height, now => states.push(now), { flush: 'sync' }))
      read.value = { ...read.value! }
      await vi.advanceTimersByTimeAsync(1000)
      expect(state.height).toBe('waiting')
      expect(states).toEqual([])
    })
    it.each<[string, (made: Awaited<ReturnType<typeof hear>>) => void]>([
      ['goes to another step', ({ read }) => { read.value = sent('before') }],
      ['switches the layer off', () => { on.height = false }],
      ['leaves', () => scope.stop()],
    ])('is not asked for any more once the reader %s', async (_, go) => {
      const made = await hear()
      go(made)
      await vi.advanceTimersByTimeAsync(0)
      vi.mocked(loadLayer).mockClear()
      await vi.advanceTimersByTimeAsync(60e3)
      expect(loadLayer).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
    })
  })
})

describe('the map key', () => {
  const { on, state } = useLayerSwitches()
  type State = typeof state.height
  const [WAITING, NOT_HERE, COLOURS, CHIPS] = ['BMKG map not published yet', 'BMKG map unavailable', 'BMKG model', 'height at the gauge']
  /** Which of these the key says. */
  function says(coastOn: boolean, height: State, coast: State) {
    Object.assign(on, { height: true, coast: coastOn })
    Object.assign(state, { height, coast, lines: 'none' })
    const [place, app] = [document.createElement('div'), createApp(TsunamiKey)]
    app.mount(place)
    const words = place.textContent!
    app.unmount()
    return [COLOURS, WAITING, NOT_HERE, CHIPS].filter(w => words.includes(w))
  }
  it.each<[height: State, coast: State, words: string[]]>([
    ['loading', 'loading', [COLOURS]],
    ['shown', 'shown', [COLOURS]],
    ['waiting', 'waiting', [WAITING]],
    ['shown', 'waiting', [COLOURS, WAITING]],
    ['failed', 'waiting', [WAITING]],
    ['shown', 'failed', [COLOURS, NOT_HERE]],
    ['none', 'failed', [NOT_HERE]],
  ])('with the sea height %s and the warned coasts %s', (height, coast, words) => {
    expect(says(true, height, coast)).toEqual(words)
  })
  it('does not speak of a layer that is switched off', () => {
    expect(says(false, 'shown', 'waiting')).toEqual([COLOURS])
  })
})

describe('the recording', () => {
  it('is the chosen gauge\'s, else that of another of BMKG\'s, else the nearest there is', () => {
    const talengen = gauge('TALENGAN-SULUT', 3.59, 125.56, 0.75)
    const bitung = gauge('BITUNG', 1.45, 125.21, 0.29)
    expect(recordingOf(AUGUST, [talengen, bitung], bitung)).toMatchObject({ own: true, name: 'Bitung', key: gaugeKey(bitung) })
    expect(recordingOf(AUGUST, [MAUROLE, talengen], MAUROLE)).toMatchObject({ own: true, key: gaugeKey(talengen) })
    const far = recordingOf(AUGUST, [MAUROLE], MAUROLE)!
    expect(far).toMatchObject({ own: false, name: 'Lembar' })
    expect(Math.round(far.km)).toBe(586)
  })
  it('is none while the service has no list of gauges yet', () => {
    for (const openGauges of [undefined, []]) expect(recordingOf({ ...AUGUST, openGauges }, [MAUROLE], null)).toBeNull()
  })
  it.each([
    ['the first sensor', 600, 1080, 600],
    ['the other, where the first sent less than half as much', 500, 1080, 1080],
    ['the only one that sent anything', 1080, 0, 1080],
  ])('is that of %s', async (_, rad, prs, shown) => {
    const quakeAt = Date.parse(AUGUST.time) + rad // each time another earthquake, as recordings are kept
    const send = (sensor: string, count: number) => Array.from({ length: count }, (_, i) => ({ sensor, slevel: 1, stime: new Date(quakeAt - 8 * 3600e3 + i * 60e3).toISOString().slice(0, 19).replace('T', ' ') }))
    const ask = vi.fn(async (_: string) => Response.json([...send('prs', prs), ...send('rad', rad), ...send('ras', 1080)]))
    vi.stubGlobal('fetch', ask)
    expect(await loadLevel(AUGUST.openGauges![1]!, quakeAt, false)).toHaveLength(shown)
    expect(new URL(ask.mock.lastCall![0]).searchParams.getAll('includesensors[]')).toEqual(['rad', 'prs'])
    vi.unstubAllGlobals()
  })
})
