import { mayHaveJustEnded } from "~shared/delay"

// When the popup first saw each game finished
export type FinalSeenAt = Record<string, number>

// Adds newly finished games, and drops those no longer listed
export const recordFinals = (
  games: any[],
  seenAt: FinalSeenAt,
  now: number
): FinalSeenAt =>
  Object.fromEntries(
    games
      .filter((game) => game.gameStatus === 3)
      .map((game) => [game.gameId, seenAt[game.gameId] ?? now])
  )

// With a TV delay, a game that just finished stays "Live" until the viewer's
// stream has caught up. The NBA doesn't say when a game ended, so the delay
// counts from when it was first seen finished.
export const holdBackFinals = (
  games: any[],
  seenAt: FinalSeenAt,
  delayMs: number,
  now: number
): any[] =>
  games.map((game) =>
    game.gameStatus === 3 &&
    now - (seenAt[game.gameId] ?? now) < delayMs &&
    mayHaveJustEnded(game.gameTimeUTC, now)
      ? { ...game, gameStatus: 2, gameStatusText: "" }
      : game
  )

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
