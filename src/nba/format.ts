// Shared, pure formatting helpers (no chrome.* so they are easy to test).

/**
 * Whole minutes played, from whatever the NBA feed or sim provides:
 * ISO-8601 durations ("PT34M12.00S", "PT34M", "PT00M45.00S"), "MM:SS"
 * strings, or plain numbers / numeric strings. Seconds are dropped.
 * Candidates are tried in order; returns "-" when none is usable.
 */
export const formatMinutes = (...candidates: unknown[]): string => {
  for (const c of candidates) {
    if (c === null || c === undefined || c === "") continue

    if (typeof c === "number") {
      if (Number.isFinite(c) && c >= 0) return String(Math.floor(c))
      continue
    }
    if (typeof c !== "string") continue
    const s = c.trim()

    const iso = s.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i)
    if (iso && (iso[1] || iso[2] || iso[3])) {
      return String(
        parseInt(iso[1] || "0", 10) * 60 + parseInt(iso[2] || "0", 10)
      )
    }

    const clock = s.match(/^(\d+):(\d{1,2})(?:\.\d+)?$/)
    if (clock) return String(parseInt(clock[1], 10))

    if (/^\d+(\.\d+)?$/.test(s)) return String(Math.floor(parseFloat(s)))
  }
  return "-"
}

// "PT04M12.00S" -> 252 (seconds). null when it isn't an ISO clock.
export const parseIsoClockSeconds = (clock: string): number | null => {
  const m = (clock || "").match(/^PT(\d+)M(\d+(?:\.\d+)?)S$/)
  return m ? parseInt(m[1], 10) * 60 + parseFloat(m[2]) : null
}

// (3, 252.4) -> "Q3 4:12"; (5, 45) -> "OT1 0:45"
export const formatPeriodClock = (period: number, seconds: number): string => {
  const label = period > 4 ? `OT${period - 4}` : `Q${period}`
  const s = Math.max(0, Math.floor(seconds))
  return `${label} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}
