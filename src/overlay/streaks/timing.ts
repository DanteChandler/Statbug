// How strong an effect is, and for how long. Times are in milliseconds.

export const LABEL_MS = 4000
export const LABEL_FADE_MS = 400
// How long a finished streak takes to disappear
export const FADE_OUT_MS = 1500

const BURST_RISE_MS = 350
const BURST_HOLD_MS = 900
const BURST_MS = 2200

// The big moment: 0 to 1 and back, by time since the milestone
export const burstStrength = (age: number): number => {
  if (age < 0 || age >= BURST_MS) return 0
  if (age < BURST_RISE_MS) return age / BURST_RISE_MS
  if (age < BURST_HOLD_MS) return 1
  return 1 - (age - BURST_HOLD_MS) / (BURST_MS - BURST_HOLD_MS)
}

// Moves the current strength towards the target; quicker in than out
export const easeStrength = (
  current: number,
  target: number,
  elapsedMs: number
): number => {
  const rate = target > current ? 0.0035 : 0.0025
  const next =
    current + (target - current) * Math.min(1, Math.max(0, elapsedMs) * rate)
  return Math.abs(target - next) < 0.005 ? target : next
}
