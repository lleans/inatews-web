/* Tells the reader about a quake in the area they chose, while the page is open. */

import type { Quake } from '~/types/api'
import { useLocalStorage } from '@vueuse/core'
import { ref, shallowRef } from 'vue'
import { matches, parseAlert, type AreaAlert } from '~/lib/area'
import { formatMag } from '~/lib/format'
import { placeName } from '~/lib/places'
import { hasId } from '~/lib/quakeList'
import { warningState } from '~/lib/tsunami/state'
import { useQuakes } from './useQuakes'
import { useSound } from './useSound'

/** Older quakes that BMKG adds late are not worth an alarm. */
const RECENT = 30 * 60e3

const alert = useLocalStorage<AreaAlert | null>('quakes:area-alert', null, {
  serializer: { read: parseAlert, write: JSON.stringify },
})
/** The settings card is open. */
const editing = ref(false)
/** The quake that set the alert off, until the reader closes the message. */
const hit = shallowRef<Quake | null>(null)

const warned = (quake: Quake) => warningState(quake, Date.now()) === 'active'
const told = new Set<string>()

async function notify(quake: Quake) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const title = `M${formatMag(quake.mag)} earthquake in your area`
  const options = { body: `${placeName(quake.place)}. Unofficial: check BMKG for tsunami information.`, tag: quake.id, icon: '/favicon.svg', data: `/quake/${quake.id}` }
  // Phones only show notifications through a service worker.
  const worker = await navigator.serviceWorker?.getRegistration()
  if (worker) worker.showNotification(title, options)
  else new Notification(title, options)
}

/** Call once, from app.vue. */
export function startAreaAlert() {
  const { onQuake } = useQuakes()
  const { play } = useSound()
  onQuake(({ message: { kind, quake }, before }) => {
    if (hit.value && before && hasId(hit.value, before.id)) hit.value = quake
    const known = [quake.id, ...quake.wibIds].some(id => told.has(id))
    const recent = Date.now() - Date.parse(quake.time) < RECENT
    if (alert.value && !known && matches(alert.value, quake) && recent) {
      told.add(quake.id)
      hit.value = quake
      navigator.vibrate?.([200, 100, 200, 100, 400])
      play(warned(quake) ? 'tsunami' : 'area')
      notify(quake)
    } else if (warned(quake) && !(before && warned(before))) {
      play('tsunami')
    } else if (kind === 'new' && recent) {
      // a poll after a long break can bring many at once
      play('quake')
    }
  })
}

/** Ask for notifications. Needs a click, and the reader may say no; the page still shows and sounds. */
export async function allowNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!('Notification' in window)) return 'unsupported'
  await navigator.serviceWorker?.register('/sw.js')
  return Notification.requestPermission()
}

export const useAreaAlert = () => ({ alert, editing, hit })
