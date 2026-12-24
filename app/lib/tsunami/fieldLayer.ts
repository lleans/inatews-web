/* Draws one of BMKG's fields, smooth at every zoom: colours that slide within a class, as BMKG's do, and change at once
   at its limits. A map that is cut off goes on in a wider one, without a seam. */

import { STEPS } from './field'
import { boxOf, type Box, type PlacedField } from './placed'
import { channel, createSeaLayer, SMOOTHLY, type SeaPicture } from './seaLayer'

/** One of BMKG's classes: from the first value to the second, from the first colour to the second. */
export interface Band { from: number, to: number, colours: readonly [Paint, Paint] }
export interface Paint { colour: string, opacity: number }
const MOST = 4

/** For a shader, after SMOOTHLY: `level()` is the value at this place, of the field or of the wider one around it, and
    how strongly it is drawn. Needs the samplers `field` and `around`, `uploadsOf` and `setField`. */
export const LEVEL = `
uniform sampler2D field; uniform sampler2D around; uniform vec4 box; uniform vec4 wider; uniform vec2 pixels;
uniform vec2 cover; uniform vec2 opacity;
vec2 read(sampler2D map, vec4 where_) {
  vec2 uv = (world - where_.xy) / where_.zw;
  if (min(uv.x, uv.y) < 0. || max(uv.x, uv.y) > 1.) return vec2(0.);
  vec3 v = smoothly(map, pixels, uv);
  return vec2(v.r / max(v.g, 1e-3) * ${(255 / STEPS).toFixed(4)}, smoothstep(cover.x, cover.y, v.g) * v.b);
}
vec2 level() {
  vec2 near = read(field, box) * vec2(1., opacity.x), far = read(around, wider) * vec2(1., opacity.y);
  float solid = near.y + (1. - near.y) * far.y;
  return vec2(mix(far.x, near.x, near.y / max(solid, 1e-4)), solid);
}
`
const upload = (placed: PlacedField | null | undefined) => (gl: WebGL2RenderingContext) => {
  const { width, height, data } = placed?.field ?? { width: 1, height: 1, data: new Uint8Array(3) }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, width, height, 0, gl.RGB, gl.UNSIGNED_BYTE, data)
}
export const uploadsOf = (placed: PlacedField | null) => [upload(placed), upload(placed?.around)]
/** Off the world: never read. */
const NOWHERE: Box = [9, 9, 1, 1]
/** `cover`: how surely a place must be covered to count, and to count in full. */
export function setField(gl: WebGL2RenderingContext, at: (name: string) => WebGLUniformLocation | null, placed: PlacedField | null, cover: readonly [number, number], opacity: readonly [number, number]) {
  gl.uniform2f(at('pixels'), placed?.field.width ?? 1, placed?.field.height ?? 1)
  gl.uniform4f(at('box'), ...(placed ? boxOf(placed) : NOWHERE))
  gl.uniform4f(at('wider'), ...(placed?.around ? boxOf(placed.around) : NOWHERE))
  gl.uniform2f(at('cover'), ...cover)
  gl.uniform2f(at('opacity'), ...opacity)
}

const FRAGMENT = `${SMOOTHLY}${LEVEL}
uniform vec4 starts[${MOST}]; uniform vec4 ends[${MOST}]; uniform vec2 limits[${MOST}];
float above(float v, float limit) { float soft = max(fwidth(v), 1e-4) * .75; return smoothstep(limit - soft, limit + soft, v); }
void main() {
  vec2 here = level();
  float value = here.x;
  vec4 sum = vec4(0.);
  for (int i = 0; i < ${MOST}; i++) {
    vec4 c = mix(starts[i], ends[i], clamp((value - limits[i].x) / (limits[i].y - limits[i].x), 0., 1.));
    sum = mix(sum, c, above(value, limits[i].x));
  }
  colour = sum * here.y;
}`

/** `opacity`: for a zoom and the picture's pixels per degree. */
export function createFieldLayer(id: string, bands: Band[], cover: readonly [number, number], opacity: (zoom: number, perDegree: number) => number) {
  const limits = Float32Array.from({ length: MOST * 2 }, (_, i) => { const band = bands[i >> 1]; return band ? (i % 2 ? band.to : band.from) : 99 + (i % 2) })
  const paints = (end: 0 | 1) => Float32Array.from({ length: MOST * 4 }, (_, i) => {
    const paint = bands[i >> 2]?.colours[end]
    if (!paint) return 0
    return i % 4 === 3 ? paint.opacity : channel(paint.colour, i % 4) * paint.opacity
  })
  const [starts, ends] = [paints(0), paints(1)]
  function pictureOf(own: PlacedField): SeaPicture {
    const { frame, around } = own
    const [box, wider] = [boxOf(own), around ? boxOf(around) : null]
    const [left, top] = [0, 1].map(i => Math.min(box[i]!, wider?.[i] ?? box[i]!)) as [number, number]
    const [right, bottom] = [0, 1].map(i => Math.max(box[i]! + box[i + 2]!, wider ? wider[i]! + wider[i + 2]! : 0)) as [number, number]
    return {
      place: map => opacity(map.getZoom(), frame.perDegree) > 0 ? [left, top, right - left, bottom - top] : null,
      uploads: uploadsOf(own),
      uniforms(gl, at, map) {
        setField(gl, at, own, cover, [opacity(map.getZoom(), frame.perDegree), around ? opacity(map.getZoom(), around.frame.perDegree) : 0])
        gl.uniform4fv(at('starts'), starts)
        gl.uniform4fv(at('ends'), ends)
        gl.uniform2fv(at('limits'), limits)
      },
    }
  }

  let picture: SeaPicture | null = null
  const { layer, redraw } = createSeaLayer(id, FRAGMENT, ['field', 'around'], () => picture)
  return {
    layer,
    show(next: PlacedField | null) {
      picture = next && pictureOf(next)
      redraw(true)
    },
  }
}
