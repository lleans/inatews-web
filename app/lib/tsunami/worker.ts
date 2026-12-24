/* Turns BMKG's pictures into fields and solves the front, away from the page's own thread. */

import { unwrapped, type LatLon } from '~/lib/geo'
import { locateByCoast } from './coast'
import { coastField, heightField, type Field } from './field'
import { locate, type Frame, type Picture } from './picture'
import type { PlacedField } from './placed'
import { COASTS, frontOf, landOf, liftedRadius, seaAt, travelTimes, type Front, type Sea, type SpeedGrid } from './travel'

export type LayerName = 'height' | 'coast'
export interface LayerRequest { name: LayerName, base: string, own: string, epicentres: LatLon[] }
export interface FrontRequest { name: 'front', epicentre: LatLon, mag: number }

const coming = new Map<string, Promise<Picture>>()
/** Both layers of a message need its travel-time picture, mostly at the same time. */
function read(url: string): Promise<Picture> {
  const known = coming.get(url)
  if (known) return known
  const picture = download(url).finally(() => coming.delete(url))
  coming.set(url, picture)
  return picture
}
async function download(url: string): Promise<Picture> {
  // over a crowded network, as after a great quake, 100 KB can take most of this
  const res = await fetch(url, { signal: AbortSignal.timeout(60e3) })
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' })
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d', { willReadFrequently: true })!
  context.drawImage(bitmap, 0, 0)
  return context.getImageData(0, 0, bitmap.width, bitmap.height)
}

const MAKE: Record<LayerName, (base: Picture, own: Picture, frame: Frame) => Field | null> = {
  height: (base, own) => heightField(own, base),
  coast: (base, own, { perDegree }) => coastField(own, base, perDegree < 10 ? 1 : 2),
}

/** Null when the pictures do not say for certain where they lie. */
async function makeField(name: LayerName, base: Picture, own: Picture, epicentres: LatLon[]): Promise<PlacedField | null> {
  let frame: Frame | null = null
  for (const epicentre of epicentres) if ((frame = locate(base, epicentre))) break
  frame ??= locateByCoast(base, landOf(await speeds(COASTS)))
  const field = frame && MAKE[name](base, own, frame)
  return field && { field, frame: frame! }
}

const seas = new Map<string, Promise<SpeedGrid>>()
async function readSea(sea: Sea): Promise<SpeedGrid> {
  const { width, height, data } = await read(sea.url)
  return { ...sea, width, height, speed: Uint8Array.from({ length: width * height }, (_, i) => data[i * 4]!) }
}
function speeds(sea: Sea): Promise<SpeedGrid> {
  const known = seas.get(sea.url)
  if (known) return known
  const grid = readSea(sea)
  seas.set(sea.url, grid)
  grid.catch(() => seas.delete(sea.url))
  return grid
}

async function layer(request: LayerRequest) {
  const [base, own] = await Promise.all([read(request.base), read(request.own)])
  const started = performance.now()
  const made = await makeField(request.name, base, own, request.epicentres)
  return { made, started, buffer: made?.field.data.buffer }
}
async function front({ epicentre, mag }: FrontRequest): Promise<{ made: Front, started: number, buffer: ArrayBufferLike }> {
  const from = unwrapped<LatLon>(epicentre)
  const sea = seaAt(from)
  if (!sea) throw new Error('no depths there')
  const grid = await speeds(sea)
  const started = performance.now()
  const made = frontOf(travelTimes(grid, from, liftedRadius(mag)), grid, from)
  return { made, started, buffer: made.data.buffer }
}

if (typeof WorkerGlobalScope !== 'undefined') {
  self.onmessage = async ({ data: { id, request } }: MessageEvent<{ id: number, request: LayerRequest | FrontRequest }>) => {
    try {
      const { made, started, buffer } = await (request.name === 'front' ? front(request) : layer(request))
      self.postMessage({ id, made, took: performance.now() - started }, { transfer: buffer ? [buffer as ArrayBuffer] : [] })
    } catch (e) {
      self.postMessage({ id, error: String(e) })
    }
  }
}
