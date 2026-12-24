/* Turns BMKG's pictures into fields and solves the front, away from the page's own thread. */

import type { LatLon } from '~/lib/geo'
import { coastField, heightField, type Field } from './field'
import { locate, type Frame, type Picture } from './picture'
import { frontOf, liftedRadius, SEA_SPEED, travelTimes, type Front, type SpeedGrid } from './travel'

export type LayerName = 'height' | 'coast'
export interface LayerRequest { name: LayerName, base: string, own: string, epicentres: LatLon[] }
export interface PlacedField { field: Field, frame: Frame }
export interface FrontRequest { name: 'front', epicentre: LatLon, mag: number }

async function read(url: string): Promise<Picture> {
  const res = await fetch(url)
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
function makeField(name: LayerName, base: Picture, own: Picture, epicentres: LatLon[]): PlacedField | null {
  for (const epicentre of epicentres) {
    const frame = locate(base, epicentre)
    const field = frame && MAKE[name](base, own, frame)
    if (field) return { field, frame: frame! }
  }
  return null
}

let sea: Promise<SpeedGrid> | null = null
async function readSea(): Promise<SpeedGrid> {
  const { width, height, data } = await read(SEA_SPEED.url)
  return { ...SEA_SPEED, width, height, speed: Uint8Array.from({ length: width * height }, (_, i) => data[i * 4]!) }
}

async function layer(request: LayerRequest) {
  const [base, own] = await Promise.all([read(request.base), read(request.own)])
  const started = performance.now()
  const made = makeField(request.name, base, own, request.epicentres)
  return { made, started, buffer: made?.field.data.buffer }
}
async function front({ epicentre, mag }: FrontRequest): Promise<{ made: Front, started: number, buffer: ArrayBufferLike }> {
  const grid = await (sea ??= readSea().catch((e) => { sea = null; throw e }))
  const started = performance.now()
  const made = frontOf(travelTimes(grid, epicentre, liftedRadius(mag)), grid)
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
