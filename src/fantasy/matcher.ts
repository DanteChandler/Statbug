import { formatPeriodClock, parseIsoClockSeconds } from "~nba/format"
import type {
  EspnRosterEntry,
  FantasyGameStatus,
  FantasyPlayer
} from "~shared/types"

import { ESPN_TEAM_ID_TO_NBA_TRICODE } from "./espn"
import { calculateEspnFantasyPoints } from "./scoring"

const NAME_SUFFIXES = new Set(["jr", "sr", "ii", "iii", "iv", "v"])

/**
 * "Nikola Joki\u0107" -> "nikola jokic", "Jaren Jackson Jr." -> "jaren jackson".
 * Strips diacritics, punctuation and generational suffixes, lowercases.
 */
export const normalizePlayerName = (name: string): string => {
  const tokens = (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0111/gi, "d")
    .replace(/\u0142/gi, "l")
    .replace(/\u00f8/gi, "o")
    .toLowerCase()
    .replace(/['\u2019`.,]/g, "")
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
  const secs = parseIsoClockSeconds(clock)
  if (secs === null || !period) return "LIVE"
  return formatPeriodClock(period, secs)
}

const gameStatusOf = (g: any): FantasyGameStatus =>
  g?.gameStatus === 3 ? "final" : g?.gameStatus === 2 ? "live" : "pre"

const statusTextOf = (g: any, status: FantasyGameStatus): string => {
  if (status === "final") return "FINAL"
  if (status === "pre") return formatTipoff(g?.gameTimeUTC)
  // Live: show the clock when it is running; at 0:00, Halftime or between
  // periods prefer NBA's own text ("Halftime", "End of 2nd")
  const secs = parseIsoClockSeconds(g?.gameClock)
  if (secs !== null && secs > 0 && g?.period)
    return formatLive(g.gameClock, g.period)
  return (
    g?.gameStatusText ||
    (g?.period ? formatLive(g.gameClock, g.period) : "LIVE")
  )
}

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

// Name variants an NBA CDN boxscore player may carry
const boxscoreNames = (p: any): string[] =>
  [`${p?.firstName ?? ""} ${p?.familyName ?? ""}`, p?.name]
    .map((n) => normalizePlayerName(n ?? ""))
    .filter(Boolean)

const splitName = (normalized: string) => {
  const parts = normalized.split(" ")
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") }
}

// Finds the player in one team's boxscore, most to least strict:
// 1. exact normalized name (firstName+familyName, or `name`)
// 2. same last name + same first initial (when unambiguous)
// 3. same last name when it is unique on that team ("Nic" vs "Nicolas")
const findBoxscorePlayer = (players: any[], espnName: string) => {
  const target = normalizePlayerName(espnName)
  const exact = players.find((p) => boxscoreNames(p).includes(target))
  if (exact) return exact

  const { first, last } = splitName(target)
  if (!first || !last) return undefined

  const sameLast = players.filter((p) =>
    boxscoreNames(p).some((n) => splitName(n).last === last)
  )
  const initialMatch = sameLast.filter((p) =>
    boxscoreNames(p).some(
      (n) => splitName(n).last === last && splitName(n).first[0] === first[0]
    )
  )
  if (initialMatch.length === 1) return initialMatch[0]
  if (sameLast.length === 1) return sameLast[0]
  return undefined
}

const loggedMisses = new Set<string>()

/**
 * Cross-references the active ESPN roster with today's NBA games.
 *
 * Guarantee: the ONLY reasons a rostered player is left out are an unknown
 * ESPN team id, or their NBA team having no game on the scoreboard. A missing
 * boxscore, an empty boxscore, an inactive player or a name mismatch NEVER
 * removes the card: it is returned with zero stats and the game's status.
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
    if (!entry) continue // team has no game on this scoreboard

    const { game, side } = entry
    const box = boxscores[game.gameId]
    // The boxscore is fresher than the scoreboard feed (and is what the main
    // Statbug bar uses), so prefer its status/period/clock when available.
    const live = box
      ? {
          ...game,
          gameStatus: box.gameStatus ?? game.gameStatus,
          period: box.period ?? game.period,
          gameClock: box.gameClock ?? game.gameClock,
          gameStatusText: box.gameStatusText ?? game.gameStatusText
        }
      : game
    const status = gameStatusOf(live)
    const clockSeconds = parseIsoClockSeconds(live.gameClock)
    const teamPlayers: any[] = box?.[`${side}Team`]?.players || []
    const bp = teamPlayers.length
      ? findBoxscorePlayer(teamPlayers, r.fullName)
      : undefined

    if (status !== "pre" && teamPlayers.length && !bp) {
      // Diagnostic only; the card is still returned below
      const key = `${game.gameId}:${r.espnId}`
      if (!loggedMisses.has(key)) {
        loggedMisses.add(key)
        console.debug(
          `[Statbug] No NBA boxscore match for ${r.fullName} (${tricode}); showing 0 stats. Boxscore players:`,
          teamPlayers.map(
            (p) =>
              `${p.name ?? `${p.firstName} ${p.familyName}`}${p.status ? ` [${p.status}]` : ""}`
          )
        )
      }
    }

    const stats = statsOf(bp?.statistics)
    result.push({
      espnId: r.espnId,
      nbaPersonId: bp ? String(bp.personId) : null,
      name: r.fullName,
      tricode,
      gameId: game.gameId,
      status,
      statusText: statusTextOf(live, status),
      ...(status === "live" &&
      clockSeconds !== null &&
      clockSeconds > 0 &&
      live.period
        ? { period: Number(live.period), clockSeconds }
        : {}),
      tipoffUtc: game.gameTimeUTC || "",
      matched: !!bp,
      stats,
      fpts: calculateEspnFantasyPoints(stats)
    })
  }
  return result
}
