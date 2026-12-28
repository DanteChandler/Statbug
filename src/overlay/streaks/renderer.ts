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
  flames?: number
}

type Renderer = {
  canvas: HTMLCanvasElement
  gl: WebGLRenderingContext
  // False while the graphics card is still preparing the shader
  isReady: () => boolean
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

  // Preparing the shader can take over a second. Asking for the result too soon
  // would freeze the page, and the video with it, so check whether it is done.
  const parallel = gl.getExtension("KHR_parallel_shader_compile")
  let ready = false
  const isReady = () => {
    if (ready) return true
    if (
      parallel &&
      !gl.isContextLost() &&
      !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)
    )
      return false
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) {
        console.warn(
          "Statbug effects unavailable:",
          gl.getProgramInfoLog(program)
        )
        renderer = null
      }
      return false
    }
    gl.useProgram(program)
    ready = true
    return true
  }

  const locations = new Map<string, WebGLUniformLocation | null>()
  return {
    canvas,
    gl,
    isReady,
    uniform: (name) => {
      if (!locations.has(name))
        locations.set(name, gl.getUniformLocation(program, name))
      return locations.get(name)!
    }
  }
}

// Starts preparing the shader, so the first streak appears on time
export const prepareEffects = () => {
  if (renderer !== undefined) return
  renderer = createRenderer()
  if (renderer) warmUp(renderer)
}

// The first draw is slow as well, so do it before there is anything to show
const warmUp = (target: Renderer) => {
  if (renderer !== target) return
  if (!target.isReady()) {
    setTimeout(() => warmUp(target), 100)
    return
  }
  const { gl } = target
  gl.viewport(0, 0, 1, 1)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.flush()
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

  prepareEffects()
  if (!renderer?.isReady()) return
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
  gl.uniform1f(uniform("flames"), frame.flames ?? 1)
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
