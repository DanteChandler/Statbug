// TV-delay snapshot selection shared by the main Statbug bar and the fantasy
// sidebar, so both pick exactly the same moment.

export const MAX_DELAY_SECONDS = 120

// The buffers only reach back 10 minutes, so a longer delay would never end
export const normalizeDelaySeconds = (value: unknown): number => {
  const seconds = Number(value)
  return Number.isFinite(seconds)
    ? Math.min(MAX_DELAY_SECONDS, Math.max(0, seconds))
    : 0
}

// Longer than any normal game, overtime included
const LONGEST_GAME_MS = 5 * 60 * 60 * 1000

// Whether a finished game may have only just ended, going by its start time.
// If so, its final score is a spoiler until the TV delay has passed.
export const mayHaveJustEnded = (startsAt: string, now = Date.now()) => {
  const age = now - Date.parse(startsAt)
  return Number.isNaN(age) || (age >= 0 && age < LONGEST_GAME_MS)
}

/**
 * Newest entry that is at least `delayMs` old (timestamp <= now - delay), so
 * we are never ahead of the viewer's TV. Returns null if the buffer doesn't
 * reach back far enough yet (just started / worker restarted).
 */
export const pickDelayed = <T extends { timestamp: number }>(
  buffer: T[],
  delayMs: number,
  now: number = Date.now()
): T | null => {
  const target = now - delayMs
  let best: T | null = null
  for (const item of buffer) {
    if (item.timestamp <= target && (!best || item.timestamp >= best.timestamp))
      best = item
  }
  return best
}
