export type DisplayMode = "off" | "statbug" | "fantasy" | "both"

export type FourthStatMode = "fouls" | "fpts"

export type EspnConfig = {
  leagueId: string
  teamId: number
  seasonId: number
}

export type Settings = {
  displayMode: DisplayMode
  fourthStatMode: FourthStatMode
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

