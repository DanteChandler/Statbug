// Handles messages from the popup and the overlay.

import {
  fetchJsonFromCandidates,
  leagueScheduleUrls,
  scoreboardUrls
} from "~nba/api"
import { parseLeagueSchedule } from "~nba/schedule"
import { normalizeDelaySeconds } from "~shared/delay"
import { canShowOverlay } from "~shared/overlay-support"
import { normalizeDisplayMode } from "~shared/settings"
import { simulator } from "~simulator"

import {
  getLatestFantasy,
  pushSimulatedFantasy,
  refreshFantasy,
  resumeFantasyFeed
} from "./fantasy-feed"
import { changeGame, resumeMainFeed } from "./main-feed"
import {
  clearOtherTabs,
  sendModeToTab,
  setOverlayMode,
  setOverlayTab
} from "./overlay-tab"
import { startSimulation, stopSimulation } from "./simulation"
import { setLatencySeconds } from "./tv-delay"

type Respond = (response?: any) => void

// The tab named in the message, or else the one that sent it
const targetTabOf = (msg: any, sender: chrome.runtime.MessageSender) =>
  typeof msg.tabId === "number" ? msg.tabId : sender.tab?.id

const setDisplayMode = (mode: string, targetTabId: number | undefined) => {
  if (mode === "off") stopSimulation()

  if (targetTabId) {
    setOverlayTab(mode === "off" ? null : targetTabId)
    setOverlayMode(mode)
    clearOtherTabs(targetTabId)
    sendModeToTab(targetTabId, mode)
    // Nothing was downloaded while it was off, so don't wait for the next poll.
    // The bar goes first so the sidebar can reuse its boxscore.
    if (mode !== "off") resumeMainFeed().then(resumeFantasyFeed)
  } else {
    clearOtherTabs(null)
    setOverlayTab(null)
  }
}

// The overlay is on in one tab only, so every other tab is "off". Read from
// storage because the worker may have just woken up.
const sendDisplayMode = (tabId: number | undefined, sendResponse: Respond) => {
  chrome.storage.local.get(
    ["displayMode", "overlayTargetTabId"],
    async (result) => {
      const isOn =
        tabId !== undefined &&
        tabId === result.overlayTargetTabId &&
        (await canShowOverlay(tabId))
      sendResponse({
        mode: isOn ? normalizeDisplayMode(result.displayMode) : "off"
      })
    }
  )
}

const sendSchedule = (sendResponse: Respond) => {
  fetchJsonFromCandidates(scoreboardUrls())
    .then((data) => {
      sendResponse({ success: true, data: data })
    })
    .catch((err) => {
      console.error("Background Fetch Error:", err)
      sendResponse({ success: false, error: err.message })
    })
}

const sendLeagueSchedule = (sendResponse: Respond) => {
  fetchJsonFromCandidates(leagueScheduleUrls())
    .then((data) => {
      const schedule = parseLeagueSchedule(data)
      const now = Date.now()
      chrome.storage.local.set({
        leagueSchedule: schedule,
        leagueScheduleFetchedAt: now
      })
      sendResponse({ success: true, schedule })
    })
    .catch((err) => {
      console.error("Background League Schedule Error:", err)
      sendResponse({ success: false, error: err.message })
    })
}

// Returning true keeps the channel open for an async response
export const handleMessage = (
  msg: any,
  sender: chrome.runtime.MessageSender,
  sendResponse: Respond
): true | void => {
  switch (msg.type) {
    case "CHANGE_GAME":
      changeGame(msg.gameId)
      return
    case "SET_LATENCY":
      setLatencySeconds(msg.seconds)
      chrome.storage.local.set({
        delaySeconds: normalizeDelaySeconds(msg.seconds)
      })
      return
    case "SET_DISPLAY_MODE":
      setDisplayMode(msg.mode, targetTabOf(msg, sender))
      return
    case "GET_DISPLAY_MODE":
      sendDisplayMode(targetTabOf(msg, sender), sendResponse)
      return true

    // Keep schedule fetches in the background worker so host permissions apply.
    case "FETCH_SCHEDULE":
      sendSchedule(sendResponse)
      return true
    case "FETCH_LEAGUE_SCHEDULE":
      sendLeagueSchedule(sendResponse)
      return true

    // Developer Simulation Mode (LAL vs. BOS)
    case "START_SIMULATION":
      startSimulation(targetTabOf(msg, sender))
      sendResponse({ success: true, running: true })
      return true
    case "STOP_SIMULATION":
      stopSimulation()
      sendResponse({ success: true, running: false })
      return true
    case "GET_SIMULATION_STATUS":
      sendResponse({ running: simulator.isRunning() })
      return true

    case "REFRESH_FANTASY":
      if (simulator.isRunning()) {
        pushSimulatedFantasy()
        sendResponse({ ok: true })
      } else {
        sendResponse(refreshFantasy(msg.source))
      }
      return true
    case "GET_FANTASY":
      sendResponse({ snapshot: getLatestFantasy() })
      return true
  }
}
