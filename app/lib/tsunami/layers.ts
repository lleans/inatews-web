/* BMKG's layers for one message, fetched when they are asked for and kept for the visit; and our front. */

import type { TsunamiEvent, TsunamiMessage } from '~/types/api'
import { unwrap, type LatLon } from '~/lib/geo'
import type { Front } from './travel'
import { continues, type PlacedField } from './placed'
import type { FrontRequest, LayerName, LayerRequest } from './worker'

export type { LayerName, PlacedField }

/** What the travel-time picture is compared with. */
const PICTURE = { height: 'height', coast: 'warning' } as const

let worker: Worker | null = null
let count = 0
const waiting = new Map<number, { resolve: (made: unknown) => void, reject: (e: Error) => void }>()

function ask<T>(request: LayerRequest | FrontRequest): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'tsunami-layers' })
    worker.onmessage = ({ data }: MessageEvent<{ id: number, made?: unknown, error?: string }>) => {
      const caller = waiting.get(data.id)
      waiting.delete(data.id)
      if (data.error) caller?.reject(new Error(data.error))
      else caller?.resolve(data.made ?? null)
    }
    worker.onerror = () => stopLayers()
  }
  return new Promise<T>((resolve, reject) => {
    waiting.set(++count, { resolve: resolve as (made: unknown) => void, reject })
    worker!.postMessage({ id: count, request })
  })
}

/** Ends the helper thread; what it made stays. */
export function stopLayers() {
  worker?.terminate()
  worker = null
  for (const { reject } of waiting.values()) reject(new Error('stopped'))
  waiting.clear()
}

/** By message and layer. Many messages repeat the same pictures, so results are shared by what the pictures hold. */
const byMessage = new Map<string, Promise<PlacedField | null>>()
const byContent = new Map<string, Promise<PlacedField | null>>()

/** Both pictures' fingerprints, without downloading them. */
async function fingerprint(urls: string[]): Promise<string | null> {
  const tags = await Promise.all(urls.map(async (url) => {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(20e3) })
    return res.ok ? res.headers.get('etag') : null
  }))
  return tags.every(Boolean) ? tags.join() : null
}

async function make(event: TsunamiEvent, message: TsunamiMessage, name: LayerName): Promise<PlacedField | null> {
  const { arrival: base, [PICTURE[name]]: own } = message.maps
  if (!base || !own) return null
  // some pictures were drawn around the epicentre of an earlier or later message
  const epicentres = [message, event, ...event.messages].map(({ lat, lon }): LatLon => ({ lat, lon: unwrap(lon) }))
    .filter((e, i, all) => all.findIndex(o => o.lat === e.lat && o.lon === e.lon) === i)
  const key = await fingerprint([base, own])
  if (!key) throw new Error('BMKG has no such picture')
  const known = byContent.get(name + key)
  if (known) return known
  const made = ask<PlacedField | null>({ name, base, own, epicentres })
  byContent.set(name + key, made)
  made.catch(() => byContent.delete(name + key))
  return made
}

/** Null when the pictures cannot be placed for certain. Rejects when they did not load; asking again tries again. */
export function loadLayer(event: TsunamiEvent, message: TsunamiMessage, name: LayerName): Promise<PlacedField | null> {
  const key = `${message.wibId} ${name}`
  const known = byMessage.get(key)
  if (known) return known
  const made = make(event, message, name)
  byMessage.set(key, made)
  made.catch(() => byMessage.delete(key))
  return made
}

/** For a message whose map of the height is cut off: the map of another message of the same tsunami that goes on where it
    ends, or null. The nearest in time first, the earlier of two. */
export async function loadAround(event: TsunamiEvent, message: TsunamiMessage, own: PlacedField): Promise<PlacedField | null> {
  const at = event.messages.findIndex(m => m.wibId === message.wibId)
  const others = event.messages.map((other, i) => ({ other, away: Math.abs(i - at) - (i > at ? 0.5 : 0) }))
    .filter(({ other }) => other.wibId !== message.wibId).sort((a, b) => a.away - b.away)
  for (const { other } of others) {
    const wide = await loadLayer(event, other, 'height').catch(() => null)
    if (wide && continues(wide, own)) return wide
  }
  return null
}

/** Where the first wave is at every minute, by our own calculation. Only the file it needs is kept, by the browser. */
export const loadFront = (epicentre: LatLon, mag: number) => ask<Front>({ name: 'front', epicentre: { lat: epicentre.lat, lon: epicentre.lon }, mag })
