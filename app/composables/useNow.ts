import { useIntervalFn } from '@vueuse/core'
import { readonly, ref } from 'vue'

const now = ref(Date.now())
const minute = ref(Date.now())

/** Call once, from app.vue. */
export function startClock() {
  useIntervalFn(() => {
    now.value = Date.now()
    if (now.value - minute.value >= 60e3) minute.value = now.value
  }, 1000)
}

/** The time in ms, every second. For clocks and the newest quake. */
export const useNow = () => readonly(now)
/** The time in ms, every minute. For lists, so they are not redrawn every second. */
export const useMinute = () => readonly(minute)
