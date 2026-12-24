import { shallowRef } from 'vue'
import type { QuakeMapHandle } from '~/lib/map/quakeMap'

/** The map once it has loaded, for the few things that need to ask it something. */
const handle = shallowRef<QuakeMapHandle | null>(null)
export const useMapHandle = () => handle
