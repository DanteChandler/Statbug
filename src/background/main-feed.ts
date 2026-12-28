// The selected game's feed for the top bar: poll, buffer, broadcast.

import {
  fetchJsonFromCandidates,
  isNotYetAvailable,
  playByPlayUrls
} from "~nba/api"
import { buildBoxscorePayload } from "~nba/boxscore"
import { pickDelayed } from "~shared/delay"
import { simulator } from "~simulator"

import { getBoxscore, logOncePerGame } from "./live-boxscore"
import { sendToOverlay } from "./overlay-tab"
import { getLatencyMs } from "./tv-delay"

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
  if (simulator.isRunning() || !gameId) return

  try {
    const { game, fetchedAt } = await getBoxscore(gameId)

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

// Broadcaster: runs every second, applies the user's latency delay
export const broadcastMain = () => {
  if (simulator.isRunning()) return
  const delayMs = getLatencyMs()
  const item = pickDelayed(dataBuffer, delayMs)
  if (item) sendToOverlay(item.payload)
  else if (dataBuffer.length > 0)
    sendToOverlay({ type: "WAITING_BOXSCORE", delayMs })
}
