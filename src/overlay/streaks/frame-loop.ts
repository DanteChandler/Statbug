// One timer for every running effect, at 30 frames a second so it stays light
// next to a live video. It stops when nothing is showing or the tab is hidden.

type Draw = (now: number, elapsedMs: number) => void

const FRAME_MS = 1000 / 30
const running = new Set<Draw>()
let request = 0
let last = 0

const tick = (time: number) => {
  request = requestAnimationFrame(tick)
  // Allow for frames arriving a little early
  if (time - last < FRAME_MS - 4) return
  const elapsed = Math.min(100, time - last)
  last = time
  const now = Date.now()
  running.forEach((draw) => draw(now, elapsed))
}

// Returns a function that stops it
export const runEveryFrame = (draw: Draw) => {
  running.add(draw)
  if (running.size === 1) request = requestAnimationFrame(tick)
  return () => {
    running.delete(draw)
    if (running.size === 0) cancelAnimationFrame(request)
  }
}
