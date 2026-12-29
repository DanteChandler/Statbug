import { normalizeDelaySeconds } from "~shared/delay"

// How far the viewer's stream is behind live, shared by both feeds
let latencyDelayMs = 0
let hasChanged = false

export const getLatencyMs = () => latencyDelayMs

export const setLatencySeconds = (seconds: number) => {
  hasChanged = true
  latencyDelayMs = normalizeDelaySeconds(seconds) * 1000
}

// Restores the saved delay at startup, unless a new one arrived while it loaded
export const restoreLatencySeconds = (seconds: unknown) => {
  if (!hasChanged) latencyDelayMs = normalizeDelaySeconds(seconds) * 1000
}
