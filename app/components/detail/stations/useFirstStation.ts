/* The station the first wave reached first: one with a recorded time, or the one we expect. */

import type { QuakeDetail } from '~/types/api'
import { computed } from 'vue'
import { stationRows } from '~/lib/arrivals'
import { firstStation } from '~/lib/stationList'
import { useStationData } from './useStationData'

export function useFirstStation(detail: () => QuakeDetail) {
  const { stations, arrivals } = useStationData(String(useRoute().params.id), () => detail().quake)
  /** Unknown until GFZ has answered: an estimate must not turn into another station a moment later. */
  const first = computed(() => (stations.value && arrivals.value ? firstStation(stationRows(detail().quake, stations.value, arrivals.value.picks, detail().shaking)) : undefined))
  return { stations, first }
}
