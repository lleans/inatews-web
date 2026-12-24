/* What the Tsunami pages put on the map, and which of BMKG's layers are switched on. */

import type { TsunamiEvent, TsunamiGauge } from '~/types/api'
import { computed, onScopeDispose, reactive, ref, shallowRef, toRef, watch, type Ref } from 'vue'
import { useMapHandle } from '~/composables/useMapHandle'
import { showPage } from '~/composables/useMapOverlay'
import { onEscape } from '~/lib/escape'
import { wibClock } from '~/lib/format'
import { mercatorY, unwrap, unwrapped, type LatLon } from '~/lib/geo'
import type { MapGauge } from '~/lib/tsunami/gaugeMarks'
import type { Recording } from '~/lib/tsunami/gauges'
import { gaugeKey, stateTag, type Step } from '~/lib/tsunami/events'
import { untilThere } from '~/lib/tsunami/late'
import { loadAround, loadLayer, stopLayers, type LayerName } from '~/lib/tsunami/layers'
import type { TsunamiLayers } from '~/lib/tsunami/mapLayers'
import { gaugeName } from '~/lib/tsunami/words'
import TsunamiKey from './TsunamiKey.vue'
import TsunamiOptions from './TsunamiOptions.vue'
import { useFront } from './useFront'

/** BMKG's two, and our own lines of arrival. */
type Switch = LayerName | 'lines'
/** `waiting`: BMKG may still upload it. `none`: BMKG has no picture we can place for the message on screen; or no lines,
    as during a warning in force. */
type LayerState = 'off' | 'loading' | 'waiting' | 'shown' | 'none' | 'failed'

const on = reactive<Record<Switch, boolean>>({ height: true, coast: false, lines: true })
const state = reactive<Record<Switch, LayerState>>({ height: 'off', coast: 'off', lines: 'none' })

/** How much wider or higher the opening view may become to hold a gauge that only has a recording. */
const WIDER = 1.5
/** The longer side of the box around some places, as a share of the world. */
function sizeOf(places: LatLon[]) {
  const span = (values: number[]) => Math.max(...values) - Math.min(...values)
  return Math.max(span(places.map(p => unwrap(p.lon) / 360)), span(places.map(p => mercatorY(p.lat))))
}
/** How long a gauge is pointed at before the map goes to it, in ms: running down the list moves nothing. */
const LINGER = 250

/** For the map key and the map options. */
export const useLayerSwitches = () => ({ on, state })

export function useEventMap(event: Ref<TsunamiEvent | null>, step: Ref<Step | null>, gauges: Ref<TsunamiGauge[]>, chosen: Ref<string | null>, recording: Ref<Recording | null>) {
  const handle = useMapHandle()
  const colorMode = useColorMode()
  const theme = computed(() => (colorMode.value === 'light' ? 'light' : 'dark'))
  const layers = shallowRef<TsunamiLayers | null>(null)
  /** The gauge under the pointer, on the map or in the list. */
  const pointed = ref<string | null>(null)
  /** The gauge whose name stays on the map: the last one the reader chose, until they close it. */
  const named = ref<string | null>(null)
  const choose = (key: string) => {
    named.value = key
    if (gauges.value.some(g => gaugeKey(g) === key)) chosen.value = key
  }
  const close = () => { named.value = null }
  onEscape('inside', () => {
    if (!named.value) return false
    close()
    return true
  })

  // a warning in force: the coasts it names are what matters
  watch(() => event.value?.state === 'active', (active) => { Object.assign(on, { height: true, coast: active }) }, { immediate: true })
  /** The gauge of the recording, when it is none of BMKG's. */
  const extra = computed<MapGauge | null>(() => {
    const r = recording.value
    return r && !r.own ? { key: r.key, lat: r.lat, lon: r.lon, height: null, name: r.name } : null
  })
  const onMap = computed<MapGauge[]>(() => [
    ...gauges.value.map(g => ({ key: gaugeKey(g), lat: g.lat, lon: g.lon, height: g.height, name: [gaugeName(g.name), g.at && wibClock(g.at)].filter(Boolean).join(' · ') })),
    ...(extra.value ? [extra.value] : []),
  ])
  /** The epicentre and everything measured. */
  const measured = computed<LatLon[]>(() => {
    if (!event.value) return []
    const middle = unwrapped<LatLon>({ lat: event.value.lat, lon: event.value.lon })
    if (gauges.value.length) return [middle, ...gauges.value.map(g => ({ lat: g.lat, lon: unwrap(g.lon) }))]
    // no gauge yet: the seas around, where the warned coasts are
    return [{ lat: middle.lat - 6, lon: middle.lon - 7 }, { lat: middle.lat + 3, lon: middle.lon + 7 }]
  })
  /** With the recording's gauge, unless that lies far off. */
  const frame = computed<LatLon[]>(() => {
    const all = extra.value ? [...measured.value, { lat: extra.value.lat, lon: unwrap(extra.value.lon) }] : measured.value
    return measured.value.length && sizeOf(all) <= WIDER * sizeOf(measured.value) ? all : measured.value
  })
  showPage(() => ({ key: TsunamiKey, options: TsunamiOptions, past: event.value ? stateTag(event.value) : null, frame: frame.value }))

  let gone = false
  function take() {
    gone = true
    layers.value?.remove()
    layers.value = null
  }
  watch(handle, async (map) => {
    layers.value = null // a map that went away took its layers along
    if (!map) return
    // comes with the map's own code, so that the words of a warning never wait for it
    const { createTsunamiLayers } = await import('~/lib/tsunami/mapLayers')
    if (!gone && handle.value === map) layers.value = createTsunamiLayers(map.map, theme.value, choose, (key) => { pointed.value = key }, close)
  }, { immediate: true })
  // before the map builds its new style
  watch(theme, next => layers.value?.setTheme(next), { flush: 'sync' })

  for (const name of ['height', 'coast'] as const) {
    watch([layers, () => on[name], () => step.value?.message.wibId], async ([map, wanted], _, onCleanup) => {
      const mine = new AbortController()
      onCleanup(() => mine.abort())
      const [ofEvent, ofStep] = [event.value, step.value]
      if (!map || !wanted || !ofEvent || !ofStep) {
        map?.setLayer(name, null)
        state[name] = 'off'
        return
      }
      // the layer before stays until this one is ready or missing; a wait goes on when the list of messages comes anew
      if (state[name] !== 'waiting') state[name] = 'loading'
      try {
        const shapes = await untilThere(() => loadLayer(ofEvent, ofStep.message, name), ofStep.message.sentAt, mine.signal, () => {
          map.setLayer(name, null)
          state[name] = 'waiting'
        })
        if (mine.signal.aborted) return
        map.setLayer(name, shapes)
        state[name] = shapes ? 'shown' : 'none'
        if (name !== 'height' || !shapes?.field.cut) return
        const around = await loadAround(ofEvent, ofStep.message, shapes)
        if (!mine.signal.aborted && around) map.setLayer(name, { ...shapes, around })
      } catch {
        if (mine.signal.aborted) return
        map.setLayer(name, null)
        state[name] = 'failed'
      }
    }, { immediate: true })
  }

  const front = useFront(event, gauges, layers, toRef(on, 'lines'))
  watch([front.available, () => on.lines, front.state], ([can, wanted, now]) => {
    state.lines = !can ? 'none' : !wanted ? 'off' : now === 'ready' ? 'shown' : now === 'failed' ? 'failed' : 'loading'
  }, { immediate: true })
  /** The gauges that light up: those the message on screen knows, or, while the front runs, those that had measured
      their water by then. One text, so that a frame which changes nothing asks nothing of the map. */
  const lit = computed(() => {
    const now = front.time.value
    return (now === null ? step.value?.gauges ?? [] : gauges.value.filter(g => g.at && Date.parse(g.at) <= now)).map(gaugeKey).join('\n')
  })
  watch([layers, lit, onMap, chosen, pointed, named], ([map]) => {
    map?.setGauges({ gauges: onMap.value, reported: new Set(lit.value.split('\n')), chosen: chosen.value, pointed: pointed.value, named: named.value, quake: event.value })
  }, { immediate: true })

  // the line to the quake goes with the name: the one pointed at, else the one that stays
  const lined = computed(() => onMap.value.find(g => g.key === (pointed.value ?? named.value)) ?? null)
  watch([layers, () => lined.value?.key, () => pointed.value !== null], ([map, , moving]) => map?.setLine(lined.value, event.value, moving), { immediate: true })

  // a gauge out of sight: once back to the whole event, where they all are
  let linger: ReturnType<typeof setTimeout> | undefined
  function seek(key: string | null) {
    clearTimeout(linger)
    if (key) linger = setTimeout(() => {
      const at = onMap.value.find(g => g.key === key)
      const framed = at && frame.value.some(p => p.lat === at.lat && p.lon === unwrap(at.lon))
      if (framed && !layers.value?.sees(key) && !handle.value?.map.isMoving()) handle.value?.showFrame()
    }, LINGER)
  }
  watch(pointed, seek)
  watch(named, seek)

  onScopeDispose(() => {
    clearTimeout(linger)
    take()
    stopLayers()
  })
  return { front, pointed, choose }
}
