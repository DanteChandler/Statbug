// NBA.com live data URLs and the CDN -> S3 fallback fetch.

const NBA_CDN_BASE = "https://cdn.nba.com/static/json/liveData"
const NBA_S3_BASE =
  "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData"

const NBA_HEADERS = {
  Accept: "application/json"
}

// Thrown when every candidate URL failed; keeps the HTTP statuses we saw so
// callers can tell "file not published yet" (403/404) from real failures.
export class NbaFetchError extends Error {
  statuses: (number | null)[]
  constructor(message: string, statuses: (number | null)[]) {
    super(message)
    this.statuses = statuses
  }
}

// NBA's CDN returns 403/404 for boxscores that don't exist yet (pre-tip-off).
export const isNotYetAvailable = (err: unknown) =>
  err instanceof NbaFetchError &&
  err.statuses.length > 0 &&
  err.statuses.every((s) => s === 403 || s === 404)

// Try the CDN first, then the underlying mediaops bucket if the CDN refuses us.
export const fetchJsonFromCandidates = async (urls: string[]) => {
  const errors: string[] = []
  const statuses: (number | null)[] = []

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        // Always asks the server, but an unchanged file isn't sent again. The
        // play-by-play alone is about 400 KB when it comes from S3.
        cache: "no-cache",
        headers: NBA_HEADERS
      })

      if (!res.ok) {
        statuses.push(res.status)
        throw new Error(`${res.status} ${res.statusText}`.trim())
      }

      // Awaited so that invalid JSON also moves on to the next URL
      return await res.json()
    } catch (err) {
      if (statuses.length < errors.length + 1) statuses.push(null)
      errors.push(`${url}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  throw new NbaFetchError(
    `NBA API returned no usable response. ${errors.join(" | ")}`,
    statuses
  )
}

export const scoreboardUrls = () => [
  `${NBA_CDN_BASE}/scoreboard/todaysScoreboard_00.json`,
  `${NBA_S3_BASE}/scoreboard/todaysScoreboard_00.json`
]

export const boxscoreUrls = (gameId: string) => [
  `${NBA_CDN_BASE}/boxscore/boxscore_${gameId}.json`,
  `${NBA_S3_BASE}/boxscore/boxscore_${gameId}.json`
]

export const playByPlayUrls = (gameId: string) => [
  `${NBA_CDN_BASE}/playbyplay/playbyplay_${gameId}.json`,
  `${NBA_S3_BASE}/playbyplay/playbyplay_${gameId}.json`
]

export const leagueScheduleUrls = () => [
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json",
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json",
  "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/staticData/scheduleLeagueV2_1.json"
]
