/* Whose data is on the screen, for the line under the map key (MapLegend.vue). Whatever loads a
   source's data names it here, for as long as it shows it. */

import { computed, onScopeDispose, shallowReactive, watchEffect } from 'vue'

export interface Source { name: string, url?: string }

export const GFZ: Source = { name: 'GFZ', url: 'https://geofon.gfz.de' }
export const EARTHSCOPE: Source = { name: 'EarthScope', url: 'https://www.earthscope.org' }
/** The fault lines: Indonesia's, and the plate boundaries. */
export const FAULTS: Source[] = [{ name: 'PuSGeN 2024' }, { name: 'Bird 2003', url: 'http://peterbird.name/publications/2003_pb2002/2003_pb2002.htm' }]
const BMKG: Source = { name: 'BMKG', url: 'https://www.bmkg.go.id' }

const named = shallowReactive(new Map<symbol, Source[]>())

/** Every source in use, BMKG first, each once. */
export const sources = computed(() => {
  const all = [BMKG, ...[...named.values()].flat()]
  return all.filter((source, i) => all.findIndex(s => s.name === source.name) === i)
})

/** Call in a component's setup, with what it uses now. The names go when the component does. */
export function nameSources(inUse: () => Source[]) {
  const key = Symbol('sources')
  watchEffect(() => named.set(key, inUse()))
  onScopeDispose(() => named.delete(key))
}
