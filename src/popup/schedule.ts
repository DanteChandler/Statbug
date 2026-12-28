// Direct NBA.com fetches, for when the service worker doesn't answer. Mirrors
// ~nba/api.

import { parseLeagueSchedule } from "~nba/schedule"
import type { LeagueSchedule } from "~shared/types"

const SCOREBOARD_URL =
  "https://cdn.nba.com/static/json/liveData/scoreboard/todaysScoreboard_00.json"
const SCOREBOARD_FALLBACK_URL =
  "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/scoreboard/todaysScoreboard_00.json"

export const fetchScheduleJson = async () => {
  const urls = [SCOREBOARD_URL, SCOREBOARD_FALLBACK_URL]
  const errors: string[] = []

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        cache: "no-cache",
        headers: { Accept: "application/json" }
      })

      if (!response.ok) {
        throw new Error(`NBA API returned ${response.status}`)
      }

      // Awaited so that invalid JSON also moves on to the next URL
      return await response.json()
    } catch (err) {
      errors.push(`${url}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  throw new Error(`NBA API returned no usable response. ${errors.join(" | ")}`)
}

const LEAGUE_SCHEDULE_URLS = [
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json",
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json",
  "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/staticData/scheduleLeagueV2_1.json"
]

export const fetchLeagueScheduleJsonDirectly =
  async (): Promise<LeagueSchedule> => {
    for (const url of LEAGUE_SCHEDULE_URLS) {
      try {
        const res = await fetch(url, {
          cache: "no-cache",
          headers: { Accept: "application/json" }
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        const schedule = parseLeagueSchedule(data)
        if (chrome?.storage?.local) {
          chrome.storage.local.set({
            leagueSchedule: schedule,
            leagueScheduleFetchedAt: Date.now()
          })
        }
        return schedule
      } catch (err) {
        console.warn(`Direct schedule fetch failed for ${url}:`, err)
      }
    }
    throw new Error("NBA league schedule could not be loaded directly.")
  }
