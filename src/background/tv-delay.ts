// How far the viewer's stream is behind live, shared by both feeds
let latencyDelayMs = 0

export const getLatencyMs = () => latencyDelayMs

export const setLatencySeconds = (seconds: number) => {
  latencyDelayMs = seconds * 1000
}
