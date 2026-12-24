/* The "Fault lines" switch: whether it is on, kept in the browser, and whether the lines failed to load.
   The lines themselves live with the map. */

import { useLocalStorage } from '@vueuse/core'
import { ref } from 'vue'

const on = useLocalStorage('quakes:faults', false)
const failed = ref(false)

export const useFaults = () => ({ on, failed })
