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

// 252.9 -> "4:12", and tenths in the last minute: 9.87 -> "9.9"
export const secondsToDisplay = (secs: number): string => {
  if (secs <= 0) return "0:00"
  const m = Math.floor(secs / 60)
  const s = secs % 60
  if (m === 0) return s.toFixed(1)
  return `${m}:${Math.floor(s).toString().padStart(2, "0")}`
}
