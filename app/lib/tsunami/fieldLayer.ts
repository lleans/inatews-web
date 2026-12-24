/* Draws one of BMKG's fields with sharp, smooth outlines at every zoom. */

import { mercatorY } from '~/lib/geo'
import { STEPS } from './field'
import { channel, createSeaLayer, SMOOTHLY, type SeaPicture } from './seaLayer'
import type { PlacedField } from './worker'

/** From `from` upwards the area takes this colour, premultiplied by how solid it is. */
export interface Band { from: number, colour: string, opacity: number }
const MOST = 6

const FRAGMENT = `${SMOOTHLY}
uniform vec2 cover; uniform float opacity; uniform vec4 colours[${MOST}]; uniform float limits[${MOST}];
float above(float v, float limit) { float soft = max(fwidth(v), 1e-4) * .75; return smoothstep(limit - soft, limit + soft, v); }
void main() {
  vec2 v = smoothly(at);
  float value = v.r / max(v.g, 1e-3) * ${(255 / STEPS).toFixed(4)};
  vec4 sum = vec4(0.);
  for (int i = 0; i < ${MOST}; i++) { vec4 c = colours[i] * above(value, limits[i]); sum = c + sum * (1. - c.a); }
  colour = sum * smoothstep(cover.x, cover.y, v.g) * opacity;
}`

/** `cover`: how surely a place must be covered to be drawn, and in full. `opacity`: for a zoom and the picture's
    pixels per degree. */
export function createFieldLayer(id: string, bands: Band[], cover: readonly [number, number], opacity: (zoom: number, perDegree: number) => number) {
  const limits = Float32Array.from({ length: MOST }, (_, i) => bands[i]?.from ?? 99)
  const colours = Float32Array.from({ length: MOST * 4 }, (_, i) => {
    const band = bands[i >> 2]
    if (!band) return 0
    return i % 4 === 3 ? band.opacity : channel(band.colour, i % 4) * band.opacity
  })
  const pictureOf = ({ field: { width, height, data }, frame: { perDegree, corners: [[west, north]] } }: PlacedField): SeaPicture => ({
    size: [width, height],
    place: map => opacity(map.getZoom(), perDegree) > 0 ? [(west + 180) / 360, mercatorY(north), width / perDegree / 360, height / perDegree / 360] : null,
    upload: gl => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, width, height, 0, gl.RG, gl.UNSIGNED_BYTE, data),
    uniforms(gl, at, map) {
      gl.uniform2f(at('cover'), cover[0], cover[1])
      gl.uniform1f(at('opacity'), opacity(map.getZoom(), perDegree))
      gl.uniform4fv(at('colours'), colours)
      gl.uniform1fv(at('limits'), limits)
    },
  })

  let picture: SeaPicture | null = null
  const { layer, redraw } = createSeaLayer(id, FRAGMENT, () => picture)
  return {
    layer,
    show(next: PlacedField | null) {
      picture = next && pictureOf(next)
      redraw(true)
    },
  }
}
