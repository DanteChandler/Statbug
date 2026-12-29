import { boxscoreUrls, fetchJsonFromCandidates } from "~nba/api"

// Shared boxscore fetch: the main Statbug poll and the fantasy sync both go
// through here, so they reuse one response (2s de-dupe) and share the exact
// same `fetchedAt` timestamp. That keeps both delay buffers on the same moment.
const BOX_CACHE_TTL_MS = 2000
// Finished games only change if the NBA corrects a stat
const FINAL_CACHE_TTL_MS = 60 * 1000
const boxCache = new Map<string, { game: any; fetchedAt: number }>()
const boxInflight = new Map<string, Promise<{ game: any; fetchedAt: number }>>()

export const isFinal = (game: any) => game?.gameStatus === 3

export const getBoxscore = (gameId: string) => {
  const cached = boxCache.get(gameId)
  if (cached) {
    const ttl = isFinal(cached.game) ? FINAL_CACHE_TTL_MS : BOX_CACHE_TTL_MS
    if (Date.now() - cached.fetchedAt < ttl) return Promise.resolve(cached)
  }
  const pending = boxInflight.get(gameId)
  if (pending) return pending

  const request = fetchJsonFromCandidates(boxscoreUrls(gameId))
    .then((data) => {
      const entry = { game: data.game, fetchedAt: Date.now() }
      boxCache.set(gameId, entry)
      return entry
    })
    .finally(() => boxInflight.delete(gameId))
  boxInflight.set(gameId, request)
  return request
}

const loggedGames = new Set<string>()
export const logOncePerGame = (gameId: string, message: string) => {
  if (loggedGames.has(gameId)) return
  loggedGames.add(gameId)
  console.debug(`[Statbug] ${message} (game ${gameId}); will keep retrying.`)
}
