/* A drawing that shows its movement once, then rests on its final state, and shows it again when it is
   pointed at or focused. The parts marked `.moved` start where they were before the quake and slip to
   where CSS puts them, so nothing runs at rest. */

import { useEventListener, useIntersectionObserver, usePreferredReducedMotion } from '@vueuse/core'
import { onMounted, toValue, type MaybeRefOrGetter } from 'vue'

const BEFORE = 'translate(0, 0)'

/** `start`: at once, or when the drawing first comes into view. Returns the function that plays it. */
export function usePlay(target: MaybeRefOrGetter<HTMLElement | null | undefined>, start: 'at once' | 'in view') {
  const calm = usePreferredReducedMotion()
  let slips: Animation[] = []

  /** While it plays, asking again changes nothing. */
  function play() {
    if (calm.value === 'reduce' || slips.some(s => s.playState === 'running')) return
    slips = Array.from(toValue(target)?.querySelectorAll('.moved') ?? [], part => part.animate(
      [{ transform: BEFORE }, { transform: BEFORE, offset: 0.2 }, {}],
      { duration: 750, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    ))
  }

  if (start === 'at once') onMounted(play)
  else {
    const { stop } = useIntersectionObserver(target, (seen) => {
      if (!seen.at(-1)!.isIntersecting) return
      play()
      stop()
    }, { threshold: 0.5 })
  }
  useEventListener(target, 'pointerenter', (e: PointerEvent) => { if (e.pointerType === 'mouse') play() })
  useEventListener(target, 'focus', play)
  return play
}
