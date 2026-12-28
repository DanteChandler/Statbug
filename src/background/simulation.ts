// Starts and stops the simulator, which replaces both real feeds while running.

import { simulator } from "~simulator"

import {
  clearFantasyBuffer,
  forgetFantasySnapshots,
  getFantasyMode,
  pushSimulatedFantasy,
  resumeRealFantasy
} from "./fantasy-feed"
import {
  clearOtherTabs,
  getOverlayTab,
  sendModeToTab,
  sendToOverlay,
  setOverlayMode,
  setOverlayTab
} from "./overlay-tab"

export const startSimulation = (targetTabId: number | undefined) => {
  if (targetTabId) {
    // Keep fantasy/both so the mock sidebar shows straight away; otherwise
    // fall back to the Statbug bar as before.
    const mode = getFantasyMode()
    const keepMode = mode === "fantasy" || mode === "both"
    setOverlayTab(targetTabId, keepMode ? {} : { displayMode: "statbug" })
    setOverlayMode(keepMode ? mode : "statbug")
    clearOtherTabs(targetTabId)
    sendModeToTab(targetTabId, keepMode ? mode : "statbug")
  }

  clearFantasyBuffer()

  simulator.start((payload) => {
    sendToOverlay(payload)
    pushSimulatedFantasy()
  })
}

// Stops the simulator, clears its mock data from the overlay, and hands back
// to real polling
export const stopSimulation = () => {
  const wasRunning = simulator.isRunning()
  const tabId = getOverlayTab()
  simulator.stop()
  if (!wasRunning) return

  forgetFantasySnapshots()
  if (tabId) {
    for (const type of ["RESET_BOXSCORE", "RESET_FANTASY"])
      chrome.tabs.sendMessage(tabId, { type }).catch(() => {})
  }
  resumeRealFantasy()
}
