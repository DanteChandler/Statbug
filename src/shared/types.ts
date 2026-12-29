export type DisplayMode = "off" | "statbug" | "fantasy" | "both"

export type FourthStatMode = "fouls" | "fpts"

export type EspnConfig = {
  leagueId: string
  teamId: number
  // Absent when the team URL has none: ESPN omits it for the current season
  seasonId?: number
}

export type Settings = {
  displayMode: DisplayMode
  fourthStatMode: FourthStatMode
  // Fire and frost for hot and cold streaks in the top bar
  streakEffects: boolean
  espnLeagueUrl: string
  espnConfig: EspnConfig | null
}

// Player boxscore stat line used for fantasy scoring. Accepts both the keys
// used by our live feed (tpm, tov) and the ESPN/NBA-style aliases (fg3m, turnovers).
export type FantasyStatLine = {
  pts?: number
  tpm?: number
  fg3m?: number
  fga?: number
  fgm?: number
  fta?: number
  ftm?: number
  reb?: number
  ast?: number
  stl?: number
  blk?: number
  tov?: number
  to?: number
  turnovers?: number
}

// ── ESPN roster sync (Phase 3) ──────────────────────────────────────────────

export type EspnRosterEntry = {
  espnId: number
  fullName: string
  proTeamId: number
  lineupSlotId: number
}

export type FantasyGameStatus = "pre" | "live" | "final"

export type FantasyPlayer = {
  espnId: number
  nbaPersonId: string | null
  name: string
  tricode: string
  gameId: string
  status: FantasyGameStatus
  // "7:30 PM" | "Q3 4:12" | "FINAL"
  statusText: string
  // Live games with a running clock: lets the sidebar tick the clock locally
  period?: number
  clockSeconds?: number
  // ISO tip-off time, used for sorting upcoming games
  tipoffUtc: string
  // false when the player could not be found in the NBA boxscore
  matched: boolean
  stats: FantasyStatLine & { fouls: number }
  fpts: number
}

export type FantasyStatusState =
  | "idle"
  | "ok"
  | "needs_login"
  | "bad_config"
  | "error"

export type FantasyStatus = {
  state: FantasyStatusState
  message?: string
}

export type FantasySnapshot = {
  type: "UPDATE_FANTASY"
  status: FantasyStatus
  players: FantasyPlayer[]
  updatedAt: number
  // NBA.com scoreboard slate date ("YYYY-MM-DD"), shown in the sidebar header
  scoreboardDate?: string
}

// One game in the league schedule; `startsAt` is an ISO time, or "" if unknown
export type ScheduledGame = { away: string; home: string; startsAt: string }

// Games by US Eastern date, "YYYY-MM-DD"
export type LeagueSchedule = Record<string, ScheduledGame[]>
