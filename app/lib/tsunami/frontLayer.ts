/* The first wave of a tsunami on its way over the sea: a bright edge where it is now, and a fading trail behind it.
   It shows when, not how high, so it has one colour that is none of the heights'. */

import { mercatorY } from '~/lib/geo'
import type { Theme } from '~/lib/map/style'
import { channel, createSeaLayer, SMOOTHLY, type SeaPicture } from './seaLayer'
import { SEA_SPEED, type Front } from './travel'

const COLOUR: Record<Theme, string> = { light: '#0b2036', dark: '#ffffff' }

const FRAGMENT = `${SMOOTHLY}
uniform vec4 grid; uniform float now; uniform float trail; uniform float strength; uniform vec3 ink;
const float PI = 3.14159265;
void main() {
  float lat = degrees(2. * atan(exp(PI * (1. - 2. * world.y))) - PI / 2.);
  vec2 v = smoothly(vec2((world.x * 360. - 180. - grid.x) / grid.z, (grid.y - lat) / grid.w));
  float since = now - v.r / max(v.g, 1e-3);
  float pixel = max(fwidth(since), .08); // the numbers are good to a sixteenth of a minute
  float edge = smoothstep(0., pixel * 1.5, since) * (1. - smoothstep(pixel * 2., pixel * 4., since));
  float glow = smoothstep(0., pixel * 1.5, since) * exp(-max(since, 0.) / trail);
  colour = vec4(ink, 1.) * max(.75 * edge, .3 * glow) * smoothstep(.02, .9, v.g) * strength;
}`

export function createFrontLayer(id: string, theme: Theme) {
  let picture: SeaPicture | null = null
  let now: number | null = null
  let end = 1
  const ink = [0, 1, 2].map(i => channel(COLOUR[theme], i)) as [number, number, number]
  const { layer, redraw } = createSeaLayer(id, FRAGMENT, () => picture)
  const { west, north, east, south, step } = SEA_SPEED
  const [left, top, right, bottom] = [(west + 180) / 360, mercatorY(north), (east + 180) / 360, mercatorY(south)]
  const pictureOf = ({ width, height, data }: Front): SeaPicture => ({
    size: [width, height],
    place: () => now === null ? null : [left, top, right - left, bottom - top],
    upload: gl => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, width, height, 0, gl.RG, gl.FLOAT, data),
    uniforms(gl, at) {
      gl.uniform4f(at('grid'), west - step / 2, north + step / 2, width * step, height * step) // a cell's number is that of its middle
      gl.uniform1f(at('now'), now!)
      gl.uniform1f(at('trail'), end / 14)
      gl.uniform1f(at('strength'), Math.max(0, Math.min(1, (end - now!) / (end * 0.08))))
      gl.uniform3f(at('ink'), ...ink)
    },
  })
  return {
    layer,
    show(front: Front | null) {
      picture = front && pictureOf(front)
      redraw(true)
    },
    /** Minutes after the quake, or null for none; `until` is when the showing ends. */
    at(minutes: number | null, until: number) {
      if (minutes === null && now === null) return
      now = minutes
      end = until
      redraw(false)
    },
  }
}
