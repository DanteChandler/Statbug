import { ESPN_TEAM_ID_TO_NBA_TRICODE } from "./espn"
import { calculateEspnFantasyPoints } from "./fantasy"
import type { EspnRosterEntry, FantasyGameStatus, FantasyPlayer } from "./types"

const NAME_SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"])

/**
 * "Nikola Jokić" -> "nikola jokic", "Jaren Jackson Jr." -> "jaren jackson".
 * Strips diacritics, punctuation and generational suffixes, lowercases.
 */
export const normalizePlayerName = (name: string): string => {
  const tokens = (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .replace(/ł/gi, "l")
    .replace(/ø/gi, "o")
    .toLowerCase()
    .replace(/['’`.,]/g, "")
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean)

  while (tokens.length > 1 && NAME_SUFFIXES.has(tokens[tokens.length - 1])) {
    tokens.pop()
  }
  return tokens.join(" ")
}

const n = (v: unknown): number => {
  const num = Number(v)
  return Number.isFinite(num) ? num : 0
}

export const formatTipoff = (gameTimeUTC: string): string => {
  const d = new Date(gameTimeUTC)
  if (!gameTimeUTC || Number.isNaN(d.getTime())) return "TBD"
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
}

export const formatLive = (clock: string, period: number): string => {
  const match = (clock || "").match(/PT(\d+)M(\d+\.?\d*)S/)
  if (!match || !period) return "LIVE"
  const label = period > 4 ? `OT${period - 4}` : `Q${period}`
  const secs = Math.floor(parseFloat(match[2])).toString().padStart(2, "0")
  return `${label} ${parseInt(match[1], 10)}:${secs}`
}

const gameStatusOf = (g: any): FantasyGameStatus =>
  g?.gameStatus === 3 ? "final" : g?.gameStatus === 2 ? "live" : "pre"

const statusTextOf = (g: any, status: FantasyGameStatus): string =>
  status === "final"
    ? "FINAL"
    : status === "live"
      ? // Halftime / between periods report a zero clock; fall back to NBA text
        g?.gameClock && g?.period
        ? formatLive(g.gameClock, g.period)
        : g?.gameStatusText || "LIVE"
      : formatTipoff(g?.gameTimeUTC)

const statsOf = (s: any) => ({
  pts: n(s?.points),
  reb: n(s?.reboundsTotal),
  ast: n(s?.assists),
  stl: n(s?.steals),
  blk: n(s?.blocks),
  tov: n(s?.turnovers),
  fgm: n(s?.fieldGoalsMade),
  fga: n(s?.fieldGoalsAttempted),
  tpm: n(s?.threePointersMade),
  ftm: n(s?.freeThrowsMade),
  fta: n(s?.freeThrowsAttempted),
  fouls: n(s?.foulsPersonal)
})

// Finds the player in one team's boxscore: exact normalized name first,
// then same last name + same first initial.
const findBoxscorePlayer = (players: any[], espnName: string) => {
  const target = normalizePlayerName(espnName)
  const exact = players.find(
    (p) =>
      normalizePlayerName(`${p.firstName ?? ""} ${p.familyName ?? ""}`) ===
      target
  )
  if (exact) return exact

  const parts = target.split(" ")
  const first = parts[0]?.[0]
  const last = parts.slice(1).join(" ")
  if (!first || !last) return undefined
  const loose = players.filter((p) => {
    const norm = normalizePlayerName(
      `${p.firstName ?? ""} ${p.familyName ?? ""}`
    ).split(" ")
    return norm[0]?.[0] === first && norm.slice(1).join(" ") === last
  })
  return loose.length === 1 ? loose[0] : undefined
}

/**
 * Cross-references the active ESPN roster with today's NBA games.
 * - Players whose NBA team has no game today are excluded.
 * - Live stats come from `boxscores[gameId]` (null/missing for pre-game).
 */
export const matchRosterToGames = (
  roster: EspnRosterEntry[],
  games: any[],
  boxscores: Record<string, any | null>
): FantasyPlayer[] => {
  const gameByTricode = new Map<string, { game: any; side: "home" | "away" }>()
  for (const g of games) {
    if (g?.homeTeam?.teamTricode)
      gameByTricode.set(g.homeTeam.teamTricode, { game: g, side: "home" })
    if (g?.awayTeam?.teamTricode)
      gameByTricode.set(g.awayTeam.teamTricode, { game: g, side: "away" })
  }

  const result: FantasyPlayer[] = []
  for (const r of roster) {
    const tricode = ESPN_TEAM_ID_TO_NBA_TRICODE[r.proTeamId]
    if (!tricode) {
      console.warn(`[Statbug] Unknown ESPN proTeamId ${r.proTeamId}`)
      continue
    }
    const entry = gameByTricode.get(tricode)
    if (!entry) continue // no game today

    const { game, side } = entry
    const status = gameStatusOf(game)
    const box = boxscores[game.gameId]
    const teamPlayers: any[] = box?.[`${side}Team`]?.players || []
    const bp = teamPlayers.length
      ? findBoxscorePlayer(teamPlayers, r.fullName)
      : undefined

    if (status !== "pre" && teamPlayers.length && !bp) {
      console.warn(`[Statbug] No NBA boxscore match for ${r.fullName}`)
    }

    const stats = statsOf(bp?.statistics)
    result.push({
      espnId: r.espnId,
      nbaPersonId: bp ? String(bp.personId) : null,
      name: r.fullName,
      tricode,
      gameId: game.gameId,
      status,
      statusText: statusTextOf(game, status),
      tipoffUtc: game.gameTimeUTC || "",
      matched: !!bp,
      stats,
      fpts: calculateEspnFantasyPoints(stats)
    })
  }
  return result
}
