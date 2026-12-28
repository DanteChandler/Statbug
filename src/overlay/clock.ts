import { formatPeriodClock } from "~nba/format"

// Clock helpers for the top bar

// Formats an ISO clock string into a readable "Q3 5:30" label
export const formatPlayClock = (clock: string, period: number): string => {
  if (!clock || !period) return ""
  const match = clock.match(/PT(\d+)M(\d+\.?\d*)S/)
  if (!match) return ""
  const mins = parseInt(match[1])
  const secs = Math.floor(parseFloat(match[2]))
  const quarterLabel = period > 4 ? `OT${period - 4}` : `Q${period}`
  return `${quarterLabel} ${mins}:${secs.toString().padStart(2, "0")}`
}

// "PT04M12.00S" -> 252. Unlike parseIsoClockSeconds, unusable input is 0.
export const clockToSeconds = (clockStr: string): number => {
  if (!clockStr) return 0
  const match = clockStr.match(/PT(\d+)M(\d+\.?\d*)S/)
  if (!match) return 0
  return parseInt(match[1]) * 60 + parseFloat(match[2])
}

// What the bar's clock says. `seconds` is what's left in the period.
export const gameClockLabel = (
  gameStatus: number,
  period: number,
  seconds: number
): string => {
  if (gameStatus === 1) return "Pregame"
  if (gameStatus === 3) return "Final"
  if (!period) return ""
  if (seconds > 0) return formatPeriodClock(period, seconds)
  if (period === 2) return "Halftime"
  return period > 4 ? `End OT${period - 4}` : `End Q${period}`
}
