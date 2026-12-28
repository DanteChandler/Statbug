// Service worker entry. Listeners must be registered synchronously here so
// Chrome can wake the worker for them.

import {
  broadcastFantasy,
  fetchFantasyData,
  watchFantasySettings
} from "./fantasy-feed"
import { setupKeepalive } from "./keepalive"
import { broadcastMain, fetchGameData, restoreGame } from "./main-feed"
import { handleMessage } from "./message-router"
import { restoreOverlayTab, watchOverlayTab } from "./overlay-tab"
import { setupNbaRequestHeaders } from "./request-headers"
import { setLatencySeconds } from "./tv-delay"

setupNbaRequestHeaders()

// Attempt to load saved preferences (game ID and sync delay) when the extension boots up
try {
  chrome.storage.local.get(
    ["selectedGameId", "delaySeconds", "overlayTargetTabId", "displayMode"],
    (result) => {
      if (result.selectedGameId) restoreGame(result.selectedGameId)
      if (result.delaySeconds) setLatencySeconds(result.delaySeconds)
      if (typeof result.overlayTargetTabId === "number") {
        restoreOverlayTab(result.overlayTargetTabId, result.displayMode)
      }
    }
  )
} catch (e) {
  console.warn("Storage API not available on boot", e)
}

chrome.runtime.onMessage.addListener(handleMessage)
watchFantasySettings()
watchOverlayTab()

// One poll tick for both feeds. Main goes first so the fantasy sync can reuse
// its boxscore response (same data, same timestamp) instead of fetching again.
const pollTick = async () => {
  await fetchGameData()
  await fetchFantasyData()
}

setupKeepalive(pollTick)

setInterval(broadcastMain, 1000)
setInterval(broadcastFantasy, 1000)
pollTick()
setInterval(pollTick, 5000)
