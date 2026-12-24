/* The first wave on its way over the sea, calculated from the sea's depth: lines where it was at every half hour, and
   the wave itself, which plays once when a past event opens and again on request. Never for a warning in force: there
   only BMKG's own times count. */

import type { TsunamiEvent, TsunamiGauge } from '~/types/api'
import { useDocumentVisibility, usePreferredReducedMotion, useRafFn } from '@vueuse/core'
import { computed, onScopeDispose, readonly, ref, watch, type Ref, type ShallowRef } from 'vue'
import { nameSources } from '~/composables/useSources'
import { loadFront } from '~/lib/tsunami/layers'
import type { TsunamiLayers } from '~/lib/tsunami/mapLayers'
import { seaAt, type Front } from '~/lib/tsunami/travel'

const SECONDS = 8
/** For the map to get to the event first, in ms. */
const PAUSE = 1500
const MINUTE = 60e3
/** What the clock shows at most, in minutes: from Kamchatka to Indonesia it took nine hours. */
const LONGEST = 720

/** `lined`: the reader wants the lines. */
export function useFront(event: Ref<TsunamiEvent | null>, gauges: Ref<TsunamiGauge[]>, layers: ShallowRef<TsunamiLayers | null>, lined: Ref<boolean>) {
  const calm = usePreferredReducedMotion()
  const visibility = useDocumentVisibility()
  const available = computed(() => Boolean(event.value && event.value.state === 'ended' && event.value.mag !== null && seaAt(event.value)))
  const quakeAt = computed(() => (event.value ? Date.parse(event.value.time) : 0))
  /** Until a little after the last gauge, in minutes. */
  const end = computed(() => {
    const last = Math.max(0, ...gauges.value.map(g => (g.at ? (Date.parse(g.at) - quakeAt.value) / MINUTE : 0)))
    return Math.ceil(Math.max(90, Math.min(LONGEST, last * 1.12)) / 5) * 5
  })
  const minutes = ref<number | null>(null)
  const state = ref<'idle' | 'loading' | 'ready' | 'failed'>('idle')
  let front: Front | null = null
  let gone = false

  let asked: Promise<boolean> | null = null
  const ready = () => available.value ? asked ??= load() : Promise.resolve(false)
  async function load(): Promise<boolean> {
    state.value = 'loading'
    try {
      front = await loadFront(event.value!, event.value!.mag!)
      if (gone) return false
      layers.value?.setFront(front)
      state.value = 'ready'
      return true
    } catch {
      state.value = 'failed'
      asked = null // the next request tries again
      return false
    }
  }

  const { isActive: playing, pause, resume } = useRafFn(({ delta }) => {
    const next = (minutes.value ?? 0) + (Math.min(delta, 100) / 1000 / SECONDS) * end.value
    minutes.value = next < end.value ? next : null
    if (minutes.value === null) pause()
  }, { immediate: false, fpsLimit: 70 }) // a 120 Hz screen gets every second frame
  async function play() {
    if (!(await ready()) || gone || !available.value) return
    minutes.value ??= 0
    resume()
  }
  const toggle = () => (playing.value ? pause() : play())
  async function seek(to: number) {
    pause()
    if (await ready() && available.value) minutes.value = to || null // back at the start: at rest, with every gauge lit
  }
  watch(visibility, now => now === 'hidden' && pause())
  // BMKG warns again: from here on only its own times count
  watch(available, (can) => {
    if (can) return
    pause()
    minutes.value = null
  }, { flush: 'sync' })

  watch(layers, (map) => { if (front) map?.setFront(front) })
  watch([layers, minutes, end], ([map, now, until]) => map?.setClock(now, until))
  watch([layers, available, lined, visibility], async ([map, can, wanted, seen]) => {
    map?.setLines(can && wanted)
    if (!map || !can || !wanted || seen === 'hidden') return
    await map.drawn()
    if (!gone) ready()
  }, { immediate: true })

  // once, for a reader who did not ask for less motion
  let first: ReturnType<typeof setTimeout> | undefined
  let warned = false // read while it was in force: its end is news enough, and nothing starts to play
  watch([layers, available, visibility], ([map, can, seen]) => {
    warned ||= event.value?.state === 'active'
    if (warned || first || !map || !can || calm.value === 'reduce' || seen === 'hidden') return
    first = setTimeout(async () => {
      await map.drawn()
      if (minutes.value === null && !playing.value && !gone) play()
    }, PAUSE)
  }, { immediate: true })

  nameSources(() => (state.value === 'ready' ? [{ name: 'NOAA', url: 'https://www.ncei.noaa.gov/products/etopo-global-relief-model' }] : []))
  onScopeDispose(() => {
    gone = true
    clearTimeout(first)
    pause()
  })
  return {
    available, end, calm: computed(() => calm.value === 'reduce'), state: readonly(state), minutes: readonly(minutes), playing, play, toggle, seek,
    /** The moment on the clock, as a time. */
    time: computed(() => (minutes.value === null ? null : quakeAt.value + minutes.value * MINUTE)),
  }
}
export type FrontPlayer = ReturnType<typeof useFront>
