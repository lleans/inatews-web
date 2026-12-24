/* The 30 different pictures behind BMKG's messages for its five tsunami events so far, packed: three to a message,
   three colours each. The travel-time picture is kept by the steps between its colours, the other two by what
   differs from it. */
import { readFileSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'
import type { LatLon } from '~/lib/geo'
import type { Picture } from '~/lib/tsunami/picture'

/** The first message each set came with, and the epicentre it is drawn around. */
const MESSAGES: [id: string, epicentre: LatLon][] = [
  ['20250730110705', { lat: 52.51, lon: 160.26 }], // the epicentre lies outside these pictures
  ['20250730140355', { lat: 52.56, lon: 160.04 }], // drawn around the epicentre of a later message
  ['20250730160350', { lat: 52.51, lon: 160.26 }],
  ['20251010085144', { lat: 7.34, lon: 126.87 }],
  ['20251010132510', { lat: 7.23, lon: 126.83 }],
  ['20260402055618', { lat: 1.25, lon: 126.27 }],
  ['20260608064042', { lat: 5.69, lon: 125.05 }],
  ['20260608065124', { lat: 5.79, lon: 125.14 }],
  ['20260815050037', { lat: -8.33, lon: 121.32 }],
  ['20260815050954', { lat: -8.41, lon: 121.39 }],
]
export const [WIDTH, HEIGHT] = [320, 240]

export interface PictureSet { id: string, epicentre: LatLon, arrival: Picture, height: Picture, warning: Picture }

export function readPictures(): PictureSet[] {
  const packed = brotliDecompressSync(readFileSync(new URL('./pictures.br', import.meta.url)))
  const pixels = WIDTH * HEIGHT
  let at = 0
  const next = (base: Picture | null): Picture => {
    const data = new Uint8ClampedArray(pixels * 4).fill(255)
    for (let c = 0; c < 3; c++) {
      for (let i = c; i < data.length; i += 4) data[i] = (packed[at++]! + (base ? base.data[i]! : c ? data[i - 1]! : 0)) & 255
    }
    return { width: WIDTH, height: HEIGHT, data }
  }
  return MESSAGES.map(([id, epicentre]) => {
    const arrival = next(null)
    return { id, epicentre, arrival, height: next(arrival), warning: next(arrival) }
  })
}

/** The speeds in public/data/sea-speed-far-1.webp, 1120 x 528, packed for Node, which reads no WebP. */
export const readCoasts = () => new Uint8Array(brotliDecompressSync(readFileSync(new URL('./sea-speed-far.br', import.meta.url))))
