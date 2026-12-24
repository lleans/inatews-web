/* The owner's alerts, kept by the API. The code stays in this browser and opens them. */

import { useLocalStorage } from '@vueuse/core'
import { computed, ref, shallowRef } from 'vue'
import { askWatchdog, WatchdogError, type Overview, type Preview, type WantedWatch, type WatchEvent } from '~/lib/watchdog/api'

const key = useLocalStorage('quakes:watchdog-key', '')
const overview = shallowRef<Overview | null>(null)
const problem = ref('')
const busy = ref(false)

/** Runs one call and keeps what came back. True when it worked; otherwise `problem` says why. */
async function run(method: string, path = '', body?: unknown): Promise<boolean> {
  busy.value = true
  problem.value = ''
  try {
    overview.value = await askWatchdog<Overview>(key.value, method, path, body)
    return true
  } catch (e) {
    problem.value = (e as Error).message
    if (e instanceof WatchdogError && e.kind === 'key') lock()
    return false
  } finally {
    busy.value = false
  }
}

function lock() {
  key.value = ''
  overview.value = null
}

async function unlock(code: string) {
  key.value = code.trim()
  // only a code that worked is kept
  if (!await run('GET')) key.value = ''
}

export const useWatchdog = () => ({
  overview, problem, busy, unlock, lock,
  unlocked: computed(() => Boolean(key.value)),
  load: () => run('GET'),
  save: (id: string, watch: WantedWatch) => run('PUT', `/${id}`, watch),
  remove: (id: string) => run('DELETE', `/${id}`),
  test: (id: string, event: WatchEvent) => run('POST', `/${id}/test`, { event }),
  /** Exactly what `test` sends for that kind, once the message is stored. */
  preview: (template: string, event: WatchEvent, name: string) => askWatchdog<Preview>(key.value, 'POST', '/preview', { template, event, name }),
})
