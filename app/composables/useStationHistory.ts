/* What every station has recorded before: one answer for all of them, fetched when stations are first shown.
   A station's history is part of the address, so the back button closes it. */

import type { StationHistory } from '~/types/api'
import { ref, shallowRef } from 'vue'
import { api } from '~/lib/api'
import { pastShaking, stationCode } from '~/lib/stationHistory'

const history = shallowRef<StationHistory | null>(null)
const failed = ref(false)
let asked = false

export async function loadStationHistory() {
  if (asked) return
  asked = true
  failed.value = false
  try {
    history.value = await api.stationHistory()
  } catch (e) {
    console.warn('station history', e)
    failed.value = true
    asked = false // the next tab with stations asks again
  }
}

const past = (code: string) => (history.value ? pastShaking(history.value, code) : [])

/** Shows a station, its place and its history, in place of the tab. One that only recorded, such as II.KAPI, has no history. */
function openStation(code: string) {
  if (stationCode(code)) navigateTo({ path: useRouter().currentRoute.value.path, query: { station: code } })
}

export const useStationHistory = () => ({ history, failed, past, openStation })
