/* Which quakes the live list and the map show. */

import type { Quake } from '~/types/api'
import { computed, ref, watch } from 'vue'
import { withMonth } from '~/lib/quakeList'
import { useMonth } from './useMonth'
import { useMinute } from './useNow'
import { useQuakes } from './useQuakes'

export const FILTERS = [
  { id: 'day', label: '24h', name: '24 hours' },
  { id: 'week', label: '7d', name: '7 days' },
  { id: 'month', label: '30d', name: '30 days' },
  { id: 'felt', label: 'Felt', name: 'Felt, 7 days' },
  { id: 'strong', label: 'M5+', name: 'M5 and up, 7 days' },
] as const
export type FilterId = typeof FILTERS[number]['id']

/** Rows shown at first, and added by each "show more". */
export const LIST_PAGE = 40

const filter = ref<FilterId>('day')
const search = ref('')
/** How far the list is unfolded, so it is where the reader left it when they come back. */
const limit = ref(LIST_PAGE)
watch([filter, search], () => { limit.value = LIST_PAGE })

export function useQuakeFilter() {
  const { quakes } = useQuakes()
  const { month, everySize } = useMonth()
  const minute = useMinute()
  const passes = (q: Quake) => {
    if (filter.value === 'day') return minute.value - Date.parse(q.time) < 86400e3
    if (filter.value === 'felt') return Boolean(q.felt)
    if (filter.value === 'strong') return (q.mag ?? 0) >= 5
    return true
  }
  const whole = computed(() => (filter.value === 'month' ? withMonth(quakes.value, month.value, everySize.value) : quakes.value))
  const shown = computed(() => {
    const words = search.value.trim().toLowerCase()
    return whole.value.filter(q => passes(q) && (!words || `${q.place} ${q.felt ?? ''}`.toLowerCase().includes(words)))
  })
  return { filter, search, shown, limit }
}
