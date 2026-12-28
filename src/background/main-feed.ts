// The selected game's feed for the top bar: poll, buffer, broadcast.

import {
  fetchJsonFromCandidates,
  isNotYetAvailable,
  playByPlayUrls
} from "~nba/api"
import { buildBoxscorePayload } from "~nba/boxscore"
import { pickDelayed } from "~shared/delay"
import { simulator } from "~simulator"

import { getBoxscore, isFinal, logOncePerGame } from "./live-boxscore"
import { isBarShowing, sendToOverlay } from "./overlay-tab"
import { getLatencyMs } from "./tv-delay"

// Longer than a few missed polls
const STALE_MS = 15000

let currentGameId = ""
// Buffer to store historical API responses so we can artificially delay the broadcast
let dataBuffer: { timestamp: number; payload: any }[] = []

// Restores the saved game at startup; the next poll fetches it
export const restoreGame = (gameId: string) => {
  currentGameId = gameId
}

export const changeGame = (gameId: string) => {
  if (gameId !== currentGameId) {
    currentGameId = gameId
    dataBuffer = []
    // The new game may not show until the TV delay has passed, so don't leave
    // the old one up
    if (getLatencyMs() > 0 && !simulator.isRunning())
      sendToOverlay({ type: "RESET_BOXSCORE" })
  }
  fetchGameData()
}

// Main function to pull live data from NBA's static CDN
export const fetchGameData = async () => {
  // The user can switch games while a request is in flight
  const gameId = currentGameId
  if (simulator.isRunning() || !gameId || !isBarShowing()) return

  try {
    const { game, fetchedAt } = await getBoxscore(gameId)
    // A finished game is only fetched again once a minute
    if (isFinal(game) && dataBuffer.at(-1)?.timestamp === fetchedAt) return

    let actions: any[] = []
    try {
      const pbpData = await fetchJsonFromCandidates(playByPlayUrls(gameId))
      actions = pbpData.game?.actions || []
    } catch (e) {
      console.warn("PBP not available")
    }

    if (gameId !== currentGameId) return

    const payload = buildBoxscorePayload(game, actions, fetchedAt)
    dataBuffer.push({ timestamp: fetchedAt, payload })
    if (dataBuffer.length > 120) dataBuffer.shift()
  } catch (e) {
    if (isNotYetAvailable(e)) {
      // Boxscore file isn't published yet (pre-tip-off): not an error
      logOncePerGame(gameId, "Boxscore not published yet")
    } else {
      console.error("Boxscore fetch failed", e)
    }
  }
}

// The bar was turned on. Data from before a break would show old stats until
// the TV delay catches up, so drop it.
export const resumeMainFeed = () => {
  const last = dataBuffer.at(-1)
  if (
    last &&
    last.payload.gameStatus !== 3 &&
    Date.now() - last.timestamp > STALE_MS
  )
    dataBuffer = []
  return fetchGameData()
}

// Broadcaster: runs every second, applies the user's latency delay
export const broadcastMain = () => {
  if (simulator.isRunning()) return
  const delayMs = getLatencyMs()
  const item = pickDelayed(dataBuffer, delayMs)
  if (item) sendToOverlay(item.payload)
  else if (dataBuffer.length > 0)
    sendToOverlay({ type: "WAITING_BOXSCORE", delayMs })
}
