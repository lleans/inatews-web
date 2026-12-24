/* A layer of our own on the map, drawn by the graphics card and only where the map drew sea: the ground below is
   see-through while these layers are on the map, so sea is what is already painted. */

import type { CustomLayerInterface, CustomRenderMethodInput, Map } from 'maplibre-gl'

const VERTEX = `#version 300 es
uniform mat4 matrix; uniform vec4 place; in vec2 corner; out vec2 at; out vec2 world;
void main() { at = corner; world = place.xy + corner * place.zw; gl_Position = matrix * vec4(world, 0., 1.); }`

/** For a fragment shader: reads the texture `field` of `size` cells as a smooth surface.
    The B-spline in four samples is GPU Gems 2, chapter 20. */
export const SMOOTHLY = `#version 300 es
precision highp float;
uniform sampler2D field; uniform vec2 size;
in vec2 at; in vec2 world; out vec4 colour;
vec2 smoothly(vec2 uv) {
  vec2 p = uv * size - .5, f = fract(p), i = p - f;
  vec2 a = (1. - f) * (1. - f) * (1. - f) / 6., b = 2. / 3. - .5 * f * f * (2. - f), d = f * f * f / 6., c = 1. - a - b - d;
  vec2 ab = a + b, cd = c + d, l = (i - .5 + b / ab) / size, h = (i + 1.5 + d / cd) / size;
  return ab.y * (ab.x * texture(field, l).rg + cd.x * texture(field, vec2(h.x, l.y)).rg)
       + cd.y * (ab.x * texture(field, vec2(l.x, h.y)).rg + cd.x * texture(field, h).rg);
}
`

function program(gl: WebGL2RenderingContext, fragment: string) {
  const made = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    gl.attachShader(made, shader)
    gl.deleteShader(shader)
  }
  gl.bindAttribLocation(made, 0, 'corner')
  gl.linkProgram(made)
  if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`tsunami layer: ${gl.getProgramInfoLog(made)}`)
  return made
}

export interface SeaPicture {
  /** Where it lies on MapLibre's world of 0 to 1: left, top, width, height. Null: nothing to draw now. */
  place(map: Map): [number, number, number, number] | null
  size: [number, number]
  /** Puts the numbers into the texture. */
  upload(gl: WebGL2RenderingContext): void
  uniforms(gl: WebGL2RenderingContext, at: (name: string) => WebGLUniformLocation | null, map: Map): void
}

/** Draws nothing where WebGL cannot, and only when the map draws anyway. */
export function createSeaLayer(id: string, fragment: string, picture: () => SeaPicture | null) {
  let map: Map | null = null
  let gl: WebGL2RenderingContext | null = null
  let shader: WebGLProgram | null = null
  let corners: WebGLBuffer | null = null
  let texture: WebGLTexture | null = null
  let fresh = false

  const layer: CustomLayerInterface = {
    id, type: 'custom', renderingMode: '2d',
    onAdd(onto, context) {
      map = onto
      gl = context as WebGL2RenderingContext
      try {
        shader = program(gl, fragment)
      } catch (e) {
        console.warn(e) // then the map simply has no layer
        return
      }
      corners = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, corners)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
      texture = gl.createTexture()
      fresh = true
    },
    render(_, { defaultProjectionData }: CustomRenderMethodInput) {
      const now = picture()
      const place = now && map && now.place(map)
      if (!gl || !shader || !now || !place) return
      const at = (name: string) => gl!.getUniformLocation(shader!, name)
      gl.useProgram(shader)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      if (fresh) {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
        now.upload(gl)
        for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value)
        fresh = false
      }
      gl.uniformMatrix4fv(at('matrix'), false, defaultProjectionData.mainMatrix as Float32List)
      gl.uniform4f(at('place'), ...place)
      gl.uniform2f(at('size'), ...now.size)
      gl.uniform1i(at('field'), 0)
      now.uniforms(gl, at, map!)
      gl.bindVertexArray(null)
      gl.bindBuffer(gl.ARRAY_BUFFER, corners)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.STENCIL_TEST)
      gl.disable(gl.CULL_FACE)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA) // nothing where nothing is painted yet: on land
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    onRemove() {
      gl?.deleteProgram(shader)
      gl?.deleteBuffer(corners)
      gl?.deleteTexture(texture)
      gl = null
      map = null
      shader = null
    },
  }
  return {
    layer,
    /** Draw again; `anew` when the texture's numbers changed. */
    redraw(anew: boolean) {
      fresh ||= anew
      map?.triggerRepaint()
    },
  }
}

export const channel = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
