/* Shows a new earthquake on the live map: glide to it, let its rings spread, move outward with them.
   The reader comes first: while they are busy the quake is only offered, and any touch stops the camera. */

import type { Quake } from '~/types/api'
import { useDocumentVisibility } from '@vueuse/core'
import { computed, nextTick, onScopeDispose, ref, watch, type ShallowRef } from 'vue'
import { useAreaAlert } from '~/composables/useAreaAlert'
import { useArrivals } from '~/composables/useArrivals'
import { useFollow } from '~/composables/useFollow'
import { useQuakeFilter } from '~/composables/useQuakeFilter'
import type { QuakeMapHandle } from '~/lib/map/quakeMap'
import { hasId } from '~/lib/quakeList'
import { interrupts, replay, stillRing, strongest, type Rings } from '~/lib/replay'

/** After the reader has moved the map, it is left alone for this long. */
const HANDS_OFF = 30e3
/** A quake is offered, or shown to a returning reader, only while it is this young. */
const RECENT = 10 * 60e3
const OFFER = 3 * 60e3
const STILL_MS = 6000

const age = (quake: Quake) => (Date.now() - Date.parse(quake.time)) / 1000

export function useNewQuakes(map: ShallowRef<QuakeMapHandle | null>, calm: () => boolean) {
  const { on, menuOpen, offered, following, replaying } = useFollow()
  const { editing } = useAreaAlert()
  const { shown } = useQuakeFilter()
  const { onNew } = useArrivals()
  const route = useRoute()
  const visible = useDocumentVisibility()

  /** Kept off the map until the camera is there. */
  const landing = ref<string | null>(null)
  const busy = computed(() => route.path !== '/' || editing.value || menuOpen.value)
  let moved = 0
  let ours = false // the camera is following, and has not been stopped
  let realTime = false
  let waiting: Quake | null = null
  let missed: Quake | null = null
  let stop = () => {}

  function offer(quake: Quake) {
    offered.value = offered.value && Date.now() - Date.parse(offered.value.time) < RECENT ? strongest(offered.value, quake) : quake
  }
  const mayMove = () => on.value && !busy.value && Date.now() - moved > HANDS_OFF

  function announce(quake: Quake) {
    if (!shown.value.some(q => hasId(q, quake.id))) return // the reader has filtered it out
    if (visible.value === 'hidden') {
      if (!missed || quake.time > missed.time) missed = quake
    } else if (following.value && !interrupts(quake, following.value)) {
      // rings in real time go on for minutes: too long to wait for
      if (realTime) offer(quake)
      else waiting = strongest(waiting, quake)
    } else if (mayMove()) {
      show(quake)
    } else {
      offer(quake)
    }
  }

  function release() {
    if (ours) map.value?.camera.stop()
    ours = false
  }

  function finish() {
    stop()
    release()
    following.value = landing.value = null
    replaying.value = realTime = false
    map.value?.setWaves(null)
  }

  async function show(quake: Quake) {
    const view = map.value
    if (!view) return
    finish()
    let running = true
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    stop = () => {
      running = false
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
    if (offered.value && hasId(offered.value, quake.id)) offered.value = null
    following.value = quake
    landing.value = quake.id
    ours = true
    await view.camera.glideTo(quake)
    if (!running) return
    landing.value = null

    const rings = replay(quake)
    const place = { lat: quake.lat, lon: quake.lon }
    const start = performance.now()
    const over = () => {
      finish()
      const next = waiting
      waiting = null
      if (next) announce(next)
    }

    if (calm()) {
      const still = stillRing(rings, age(quake))
      if (ours) view.camera.widen(still.p, 0)
      const fade = () => {
        const strength = 1 - (performance.now() - start) / STILL_MS
        if (strength <= 0) return over()
        view.setWaves({ ...place, ...still, strength })
        timer = setTimeout(fade, 100)
      }
      return fade()
    }

    const draw = (ringsNow: Rings) => view.setWaves({ ...place, ...ringsNow })
    let last = start
    replaying.value = true
    const step = (now: number) => {
      const next = rings(Math.max(0, now - start), age(quake))
      if (!next) return over()
      draw(next)
      if (!next.fast) {
        replaying.value = false
        realTime = true
        if (ours) view.camera.showWidest()
        if (waiting) offer(waiting)
        waiting = null
        return tick()
      }
      if (ours) view.camera.widen(next.p, (now - last) / 1000)
      last = now
      frame = requestAnimationFrame(step)
    }
    // in real time a ring moves about 2 pixels a second
    const tick = () => {
      const next = rings(Infinity, age(quake))
      if (!next || next.strength <= 0) return over()
      draw(next)
      timer = setTimeout(tick, 250)
    }
    frame = requestAnimationFrame(step)
  }

  onScopeDispose(onNew(announce).off)
  watch(visible, (now) => {
    const quake = missed
    if (now === 'hidden' || !quake) return
    missed = null
    if (age(quake) * 1000 < RECENT) announce(quake)
  })
  watch(busy, (is) => { if (is) release() })
  watch(() => route.path, (path) => { if (path !== '/') finish() }, { flush: 'sync' })
  watch(offered, (quake, _, cleanup) => {
    const timer = quake && setTimeout(() => { offered.value = null }, OFFER)
    cleanup(() => { if (timer) clearTimeout(timer) })
  })
  onScopeDispose(finish)

  return {
    landing,
    /** The reader is moving the map, not we. */
    onMoved: () => { moved = Date.now() },
    /** The reader has touched the map. */
    onTouched: release,
    /** The reader asked to see the quake on offer. */
    async accept() {
      const quake = offered.value!
      offered.value = null
      editing.value = false
      await navigateTo('/')
      await nextTick() // the wider panel of the quake's page is gone
      show(quake)
    },
  }
}
