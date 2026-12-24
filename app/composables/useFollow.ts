/* The map following new earthquakes: the reader's switch, and what the map is showing them right now.
   The camera work itself is in components/map/useNewQuakes.ts, loaded with the map. */

import type { Quake } from '~/types/api'
import { useLocalStorage } from '@vueuse/core'
import { ref, shallowRef } from 'vue'

const on = useLocalStorage('quakes:follow', true)
/** The menu at the top is open. */
const menuOpen = ref(false)
/** A new quake the camera did not go to, offered to the reader instead. */
const offered = shallowRef<Quake | null>(null)
/** The quake whose rings are being shown. */
const following = shallowRef<Quake | null>(null)
/** The rings run faster than real time. */
const replaying = ref(false)
/** The strongest listed quake far from Indonesia that is out of view, and which way it lies, in degrees. */
const farAway = shallowRef<{ quake: Quake, direction: number } | null>(null)
/** Indonesia is out of view. */
const away = ref(false)

export const useFollow = () => ({ on, menuOpen, offered, following, replaying, farAway, away })
