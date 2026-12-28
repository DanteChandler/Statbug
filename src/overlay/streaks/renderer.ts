// Draws the shader into ordinary canvases. The page allows only a few WebGL
// contexts and the site's video player may need some, so all effects share one.

import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shader"

export type EffectFrame = {
  isFire: boolean
  time: number
  strength: number
  seed: number
  spread?: number
  icicles?: number
}

type Renderer = {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  uniform: (name: string) => WebGLUniformLocation | null
}

// undefined: not tried yet. null: WebGL is unavailable.
let renderer: Renderer | null | undefined

const createRenderer = (): Renderer | null => {
  const canvas = document.createElement("canvas")
  const gl = canvas.getContext("webgl", { antialias: false })
  if (!gl) return null

  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.bindAttribLocation(program, 0, "position")
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Statbug effects unavailable:", gl.getProgramInfoLog(program))
    return null
  }
  gl.useProgram(program)

  // One triangle that covers the whole canvas
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  )
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  // The graphics driver can drop the context; start again on the next frame
  canvas.addEventListener("webglcontextlost", () => {
    renderer = undefined
  })

  const locations = new Map<string, WebGLUniformLocation | null>()
  return {
    canvas,
    gl,
    uniform: (name) => {
      if (!locations.has(name))
        locations.set(name, gl.getUniformLocation(program, name))
      return locations.get(name)!
    }
  }
}

export const pixelRatio = () =>
  Math.min(2, Math.max(1, window.devicePixelRatio || 1))

// Replaces the canvas's contents. Leaves it blank if WebGL is unavailable.
export const drawEffect = (target: HTMLCanvasElement, frame: EffectFrame) => {
  const ratio = pixelRatio()
  const { clientWidth, clientHeight } = target
  const width = Math.round(clientWidth * ratio)
  const height = Math.round(clientHeight * ratio)
  const context = target.getContext("2d")
  if (!context || !width || !height) return
  if (target.width !== width) target.width = width
  if (target.height !== height) target.height = height
  context.clearRect(0, 0, width, height)
  if (frame.strength < 0.01) return

  if (renderer === undefined) renderer = createRenderer()
  if (!renderer) return
  const { canvas, gl, uniform } = renderer

  // Only ever grows, so switching between effects does not reallocate it
  if (canvas.width < width) canvas.width = width
  if (canvas.height < height) canvas.height = height
  gl.viewport(0, 0, width, height)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform2f(uniform("size"), clientWidth, clientHeight)
  gl.uniform1f(uniform("time"), frame.time)
  gl.uniform1f(uniform("spread"), frame.spread ?? 0)
  gl.uniform1f(uniform("strength"), frame.strength)
  gl.uniform1f(uniform("seed"), frame.seed)
  gl.uniform1f(uniform("scale"), ratio)
  gl.uniform1f(uniform("icicles"), frame.icicles ?? 0)
  gl.uniform1i(uniform("isFire"), frame.isFire ? 1 : 0)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  context.drawImage(
    canvas,
    0,
    canvas.height - height,
    width,
    height,
    0,
    0,
    width,
    height
  )
}
