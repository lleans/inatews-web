/* Tells the reader about a quake in the area they chose, and about BMKG's tsunami warning for it, while the page is open. */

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
/** The quakes the reader was told of, by each of their ids; `true` once BMKG's warning was told too. */
const told = new Map<string, boolean>()

/** `another`: a warning is in force for some other quake. */
async function notify(quake: Quake, another: boolean) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const [mag, place] = [`M${formatMag(quake.mag)}`, placeName(quake.place)]
  // a notification with the tag of an earlier one would replace it without a sound
  const [title, body, tag] = warned(quake)
    ? ['BMKG tsunami warning', `${mag} ${place}. Unofficial: follow BMKG’s instructions.`, `tsunami-${quake.wibIds[0]}`]
    : [`${mag} earthquake in your area`, `${place}. ${another ? 'BMKG has issued a tsunami warning. ' : ''}Unofficial: check BMKG for tsunami information.`, quake.id]
  const options = { body, tag, icon: '/favicon.svg', data: `/quake/${quake.id}` }
  // Phones only show notifications through a service worker.
  const worker = await navigator.serviceWorker?.getRegistration()
  if (worker) worker.showNotification(title, options)
  else new Notification(title, options)
}

/** Call once, from app.vue. */
export function startAreaAlert() {
  const { quakes, onQuake } = useQuakes()
  const { play } = useSound()
  onQuake(({ message: { kind, quake }, before }) => {
    if (hit.value && before && hasId(hit.value, before.id)) hit.value = quake
    const ids = [quake.id, ...quake.wibIds]
    const known = ids.some(id => told.has(id))
    if (known && quake.tsunami?.ended) ids.forEach(id => told.set(id, false)) // the next one will be a new warning
    // not a later message of the same warning, nor the same quake under another id
    const starts = warned(quake) && !(before && warned(before)) && !ids.some(id => told.get(id))
    const recent = Date.now() - Date.parse(quake.time) < RECENT
    if (alert.value && (known ? starts : matches(alert.value, quake) && (recent || starts))) {
      ids.forEach(id => told.set(id, warned(quake)))
      hit.value = quake
      navigator.vibrate?.([200, 100, 200, 100, 400])
      play(warned(quake) ? 'tsunami' : 'area')
      notify(quake, quakes.value.some(warned))
    } else if (starts) {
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
