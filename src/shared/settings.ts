import type { DisplayMode, EspnConfig, FourthStatMode, Settings } from "./types"

export const DEFAULT_SETTINGS: Settings = {
  displayMode: "statbug",
  fourthStatMode: "fouls",
  streakEffects: true,
  espnLeagueUrl: "",
  espnConfig: null
}

export const normalizeDisplayMode = (mode: unknown): DisplayMode => {
  return mode === "off" ||
    mode === "statbug" ||
    mode === "fantasy" ||
    mode === "both"
    ? mode
    : DEFAULT_SETTINGS.displayMode
}

export const normalizeFourthStatMode = (mode: unknown): FourthStatMode => {
  return mode === "fouls" || mode === "fpts"
    ? mode
    : DEFAULT_SETTINGS.fourthStatMode
}

// On unless it was turned off
export const normalizeStreakEffects = (value: unknown): boolean =>
  value !== false

// ESPN names a season after the year it ends in, so 2026-27 is 2027. Switches
// to the new season on October 1, before the first games.
export const currentEspnSeason = (now = new Date()): number =>
  now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()

// Parses e.g. https://fantasy.espn.com/basketball/team?leagueId=123456&teamId=1
// with an optional &seasonId=2027
export const parseEspnLeagueUrl = (url: string): EspnConfig | null => {
  try {
    const parsed = new URL(url.trim())
    if (!/(^|\.)espn\.com$/i.test(parsed.hostname)) return null
    const leagueId = parsed.searchParams.get("leagueId")?.trim() ?? ""
    const teamId = Number(parsed.searchParams.get("teamId"))
    const season = parsed.searchParams.get("seasonId")?.trim()
    if (!/^\d+$/.test(leagueId)) return null
    if (!Number.isInteger(teamId) || teamId <= 0) return null
    if (!season) return { leagueId, teamId }
    const seasonId = Number(season)
    if (!Number.isInteger(seasonId) || seasonId <= 0) return null
    return { leagueId, teamId, seasonId }
  } catch {
    return null
  }
}

export const getSettings = (): Promise<Settings> =>
  new Promise((resolve) => {
    try {
      chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS), (result) => {
        resolve({
          displayMode: normalizeDisplayMode(result?.displayMode),
          fourthStatMode: normalizeFourthStatMode(result?.fourthStatMode),
          streakEffects: normalizeStreakEffects(result?.streakEffects),
          espnLeagueUrl:
            typeof result?.espnLeagueUrl === "string"
              ? result.espnLeagueUrl
              : DEFAULT_SETTINGS.espnLeagueUrl,
          espnConfig: result?.espnConfig ?? DEFAULT_SETTINGS.espnConfig
        })
      })
    } catch {
      resolve({ ...DEFAULT_SETTINGS })
    }
  })

export const setSetting = <K extends keyof Settings>(
  key: K,
  value: Settings[K]
) => {
  try {
    chrome.storage.local.set({ [key]: value })
  } catch {}
}
