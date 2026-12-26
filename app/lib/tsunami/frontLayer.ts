/* The first wave of a tsunami, by our own calculation: thin lines that stand where it was at every half hour, and, while
   it plays, a bright edge where it is now with a fading trail behind it. It shows when, not how high, so it has one
   colour that is none of the heights'. The lines keep to the sea that BMKG's model has rise: elsewhere they would only
   hide the map. */

import { mercatorY } from '~/lib/geo'
import type { Theme } from '~/lib/map/style'
import { LEVEL, setField, uploadsOf } from './fieldLayer'
import { ALONE, LATE, opacityAt, RISING, TIRING, type PlacedField } from './placed'
import { channel, createSeaLayer, SMOOTHLY, type SeaPicture } from './seaLayer'
import { LAST_LINE, LINE_EVERY, type Front } from './travel'

const COLOUR: Record<Theme, string> = { light: '#0b2036', dark: '#ffffff' }

const range = (pair: readonly [number, number]) => pair.map(v => v.toFixed(2)).join(', ')
const FRAGMENT = `${SMOOTHLY}${LEVEL}
uniform sampler2D times; uniform vec2 size; uniform vec4 grid; uniform float risen; uniform float lines; uniform float ratio;
uniform float now; uniform float trail; uniform float strength; uniform vec3 ink;
const float PI = 3.14159265;
float line(float time, float every, float slope, float width) { // thins out where lines crowd, as along a shallow coast
  float away = abs(time - every * round(time / every)) / slope;
  return smoothstep(width + ratio, width, away) * step(every * .5, time) * smoothstep(12. * ratio, 34. * ratio, every / slope);
}
void main() {
  float lat = degrees(2. * atan(exp(PI * (1. - 2. * world.y))) - PI / 2.);
  vec3 v = smoothly(times, size, vec2((world.x * 360. - 180. - grid.x) / grid.z, (grid.y - lat) / grid.w));
  float time = v.r / max(v.g, 1e-3), slope = max(fwidth(time), 1e-3);
  float still = lines * step(time, ${LAST_LINE + 1}.) * max(.62 * line(time, ${LINE_EVERY * 2}., slope, .25 * ratio), .34 * line(time, ${LINE_EVERY}., slope, 0.));
  vec3 height = level();
  still *= risen > 0. ? smoothstep(${range(RISING)}, height.x) * height.y * mix(1., ${LATE}, smoothstep(${range(TIRING)}, time)) : (1. - smoothstep(${range(ALONE)}, time)) * height.z;
  float since = now - time;
  float pixel = max(slope, .08); // in 16 bits the numbers are good to a sixteenth of a minute
  float edge = smoothstep(0., pixel * 1.5, since) * (1. - smoothstep(pixel * 2., pixel * 4., since));
  float glow = smoothstep(0., pixel * 1.5, since) * exp(-max(since, 0.) / trail);
  colour = vec4(ink, 1.) * max(still, max(.75 * edge, .3 * glow) * strength * height.z) * smoothstep(.02, .9, v.g);
}`

export function createFrontLayer(id: string, theme: Theme) {
  let picture: SeaPicture | null = null
  let lines = false
  let front: Front | null = null
  let height: PlacedField | null = null
  let now: number | null = null
  let end = 1
  const ink = [0, 1, 2].map(i => channel(COLOUR[theme], i)) as [number, number, number]
  const { layer, redraw } = createSeaLayer(id, FRAGMENT, ['times', 'field', 'around'], () => picture)
  function pictureOf({ width, height: rows, west, north, step, data }: Front): SeaPicture {
    const [left, top] = [(west + 180) / 360, mercatorY(north)]
    const [right, bottom] = [left + ((width - 1) * step) / 360, mercatorY(north - (rows - 1) * step)]
    return {
      place: map => (now === null && !lines) || !opacityAt(map.getZoom(), height, step)[0] ? null : [left, top, right - left, bottom - top],
      // in 32 bits where the card can smooth these: in 16 the lines fray when zoomed in on
      uploads: [gl => gl.texImage2D(gl.TEXTURE_2D, 0, gl.getExtension('OES_texture_float_linear') ? gl.RG32F : gl.RG16F, width, rows, 0, gl.RG, gl.FLOAT, data), ...uploadsOf(height)],
      uniforms(gl, at, map) {
        setField(gl, at, height, [0.45, 0.95], opacityAt(map.getZoom(), height, step))
        gl.uniform1f(at('risen'), height ? 1 : 0)
        gl.uniform2f(at('size'), width, rows)
        gl.uniform4f(at('grid'), west - step / 2, north + step / 2, width * step, rows * step) // a cell's number is that of its middle
        gl.uniform1f(at('lines'), lines ? 1 : 0)
        gl.uniform1f(at('ratio'), devicePixelRatio)
        gl.uniform1f(at('now'), now ?? -1)
        gl.uniform1f(at('trail'), end / 14)
        gl.uniform1f(at('strength'), now === null ? 0 : Math.max(0, Math.min(1, (end - now) / (end * 0.08))))
        gl.uniform3f(at('ink'), ...ink)
      },
    }
  }
  return {
    layer,
    show(next: Front | null) {
      front = next
      picture = front && pictureOf(front)
      redraw(true)
    },
    /** BMKG's map of the height, which the lines follow; null when there is none to see. */
    follow(next: PlacedField | null) {
      height = next
      picture = front && pictureOf(front)
      redraw(true)
    },
    setLines(on: boolean) {
      lines = on
      redraw(false)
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
