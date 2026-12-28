// TV-delay snapshot selection shared by the main Statbug bar and the fantasy
// sidebar, so both pick exactly the same moment.

/**
 * Newest entry that is at least `delayMs` old (timestamp <= now - delay), so
 * we are never ahead of the viewer's TV. If the buffer doesn't reach back far
 * enough yet (just started / worker restarted), returns the oldest entry.
 */
export const pickDelayed = <T extends { timestamp: number }>(
  buffer: T[],
  delayMs: number,
  now: number = Date.now()
): T | null => {
  if (buffer.length === 0) return null
  const target = now - delayMs
  let best: T | null = null
  for (const item of buffer) {
    if (item.timestamp <= target && (!best || item.timestamp >= best.timestamp))
      best = item
  }
  if (best) return best
  return buffer.reduce((a, b) => (b.timestamp < a.timestamp ? b : a))
}
