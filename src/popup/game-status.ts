// Start time in the viewer's timezone
export const startTimeLabel = (iso?: string): string => {
  const start = new Date(iso || NaN)
  return Number.isNaN(start.getTime())
    ? "Upcoming"
    : start.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
}

// What a game's strip in the popup says
export const gameStatusLabel = (game: any, hideLive: boolean): string => {
  if (game.gameStatus === 2) {
    const text = game.gameStatusText?.trim()
    return hideLive || !text ? "Live" : text
  }
  if (game.gameStatus === 3) return game.gameStatusText?.trim() || "Final"
  return startTimeLabel(game.gameTimeUTC)
}

// Scores are left out before tip-off, and while live if `hideLive` is set:
// with a TV delay, the current score would spoil what the viewer is watching
export const gameScores = (
  game: any,
  hideLive: boolean
): { away: number; home: number } | null => {
  if (game.gameStatus !== 3 && (game.gameStatus !== 2 || hideLive)) return null
  const away = game.awayTeam?.score
  const home = game.homeTeam?.score
  return typeof away === "number" && typeof home === "number"
    ? { away, home }
    : null
}
