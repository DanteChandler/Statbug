// The fantasy sidebar's feed: ESPN roster sync, buffer, broadcast.

import {
  ESPN_TEAM_ID_TO_NBA_TRICODE,
  EspnFetchError,
  fetchEspnRoster
} from "~fantasy/espn"
import { matchRosterToGames } from "~fantasy/matcher"
import {
  fetchJsonFromCandidates,
  isNotYetAvailable,
  scoreboardUrls
} from "~nba/api"
import { mayHaveJustEnded, pickDelayed } from "~shared/delay"
import type {
  EspnConfig,
  EspnRosterEntry,
  FantasySnapshot,
  FantasyStatus
} from "~shared/types"
import { simulator } from "~simulator"

import { getBoxscore, isFinal, logOncePerGame } from "./live-boxscore"
import { getOverlayTab, sendToOverlay } from "./overlay-tab"
import { getLatencyMs } from "./tv-delay"

const BOXSCORE_RETRY_MS = 15000
const boxscoreRetryAt: Record<string, number> = {}

// Longer than a few missed polls
const STALE_MS = 15000

const ROSTER_TTL_MS = 60 * 1000
const AUTO_REFRESH_COOLDOWN_MS = 5000

let fantasyDisplayMode = "statbug"
let fantasyConfig: EspnConfig | null = null
let cachedRoster: EspnRosterEntry[] | null = null
let rosterFetchedAt = 0
let rosterConfigKey = ""
let fantasySyncing = false
let fantasyRefreshQueued = false
let fantasyImmediateNext = false
let lastAutoRefreshAt = 0
let fantasyBuffer: { timestamp: number; payload: FantasySnapshot }[] = []
let lastBroadcastFantasy: FantasySnapshot | null = null
let lastStatusKey = ""

const fantasyEnabled = () =>
  !!fantasyConfig &&
  (fantasyDisplayMode === "fantasy" || fantasyDisplayMode === "both")

const setFantasyStatus = (status: FantasyStatus) => {
  const key = `${status.state}|${status.message ?? ""}`
  if (key === lastStatusKey) return
  lastStatusKey = key
  chrome.storage.local.set({ fantasyStatus: status })
}

const resetFantasyState = () => {
  cachedRoster = null
  rosterFetchedAt = 0
  fantasyBuffer = []
}

// Sends the current mock roster to the overlay tab (no TV delay, like the
// simulated main game). No-op unless the mode shows the sidebar.
export const pushSimulatedFantasy = () => {
  if (!simulator.isRunning()) return
  if (fantasyDisplayMode !== "fantasy" && fantasyDisplayMode !== "both") return
  const snapshot = simulator.getFantasySnapshot()
  lastBroadcastFantasy = snapshot
  setFantasyStatus({ state: "ok" })
  sendToOverlay(snapshot)
}

const applyFantasySettings = (s: {
  displayMode?: unknown
  espnConfig?: unknown
}) => {
  if (typeof s.displayMode === "string") fantasyDisplayMode = s.displayMode
  if ("espnConfig" in s) {
    fantasyConfig = (s.espnConfig as EspnConfig | null) ?? null
    const key = fantasyConfig ? JSON.stringify(fantasyConfig) : ""
    if (key !== rosterConfigKey) {
      rosterConfigKey = key
      resetFantasyState() // new league/team: refetch the roster immediately
    }
  }
  if (simulator.isRunning()) {
    // Simulating: show the mock roster right away, skip real fetching
    fantasyBuffer = []
    pushSimulatedFantasy()
    return
  }
  if (!fantasyEnabled()) {
    fantasyBuffer = []
    lastBroadcastFantasy = null
    setFantasyStatus({ state: "idle" })
  } else {
    fetchFantasyData()
  }
}

const pushFantasySnapshot = (
  status: FantasyStatus,
  players: FantasySnapshot["players"],
  scoreboardDate?: string,
  immediate = false,
  // When the underlying data was fetched; lets the delay buffer line up with
  // the main Statbug bar, which stamps its snapshots the same way
  dataTimestamp: number = Date.now()
) => {
  setFantasyStatus(status)
  const payload: FantasySnapshot = {
    type: "UPDATE_FANTASY",
    status,
    players,
    updatedAt: Date.now(),
    ...(scoreboardDate ? { scoreboardDate } : {})
  }

  // Deliver right away (skipping the TV-delay buffer) for manual refreshes and
  // whenever there is nothing to spoil. Live games, and those that may have
  // just ended, go through the delayed broadcaster.
  const canSpoil = players.some(
    (p) =>
      p.status === "live" ||
      (p.status === "final" && mayHaveJustEnded(p.tipoffUtc))
  )
  if (immediate || !canSpoil) {
    // Timestamp 0: old enough to show whatever the delay is
    fantasyBuffer = [{ timestamp: 0, payload }]
    lastBroadcastFantasy = payload
    sendToOverlay(payload)
    return
  }

  fantasyBuffer.push({ timestamp: dataTimestamp, payload })
  if (fantasyBuffer.length > 120) fantasyBuffer.shift()
}

// Pulls today's scoreboard + boxscores and matches them to the active roster.
// `immediate` bypasses the TV-delay buffer (used by the manual refresh button).
export const fetchFantasyData = async (opts: { immediate?: boolean } = {}) => {
  if (simulator.isRunning() || !fantasyEnabled() || !getOverlayTab()) return
  if (fantasySyncing) {
    // A sync is already running: queue exactly one follow-up for a refresh
    if (opts.immediate) {
      fantasyRefreshQueued = true
      fantasyImmediateNext = true
    }
    return
  }
  fantasySyncing = true
  const immediate = !!opts.immediate || fantasyImmediateNext
  fantasyImmediateNext = false

  try {
    // 1. Roster (cached, refreshed every minute or on demand)
    if (!cachedRoster || Date.now() - rosterFetchedAt > ROSTER_TTL_MS) {
      try {
        cachedRoster = await fetchEspnRoster(fantasyConfig!)
        rosterFetchedAt = Date.now()
      } catch (err) {
        const status: FantasyStatus =
          err instanceof EspnFetchError
            ? err.status
            : { state: "error", message: String(err) }
        console.warn("ESPN roster fetch failed:", status.message)
        if (!cachedRoster) {
          // Nothing to show yet: surface the error immediately
          pushFantasySnapshot(status, [], undefined, true)
          return
        }
        setFantasyStatus(status) // keep serving the cached roster
      }
    }

    // 2. Today's games
    const scoreboard = await fetchJsonFromCandidates(scoreboardUrls())
    const games: any[] = scoreboard?.scoreboard?.games || []
    const scoreboardDate: string | undefined =
      scoreboard?.scoreboard?.gameDate || undefined

    // 3. Boxscores only for started games that contain a roster player
    const tricodes = new Set(
      games.flatMap((g) => [g.homeTeam?.teamTricode, g.awayTeam?.teamTricode])
    )
    const rosterTricodes = new Set(
      cachedRoster!
        .map((r) => ESPN_TEAM_ID_TO_NBA_TRICODE[r.proTeamId])
        .filter((t) => tricodes.has(t))
    )
    const boxscores: Record<string, any | null> = {}
    const boxFetchedAts: number[] = []
    await Promise.all(
      games
        .filter(
          (g) =>
            g.gameStatus >= 2 &&
            (rosterTricodes.has(g.homeTeam?.teamTricode) ||
              rosterTricodes.has(g.awayTeam?.teamTricode))
        )
        .map(async (g) => {
          // Right around tip-off the boxscore can 403; back off briefly
          if ((boxscoreRetryAt[g.gameId] ?? 0) > Date.now()) {
            boxscores[g.gameId] = null
            return
          }
          try {
            // Shared with the main poll: same response, same timestamp
            const box = await getBoxscore(g.gameId)
            boxscores[g.gameId] = box.game ?? null
            // Finished games are cached for longer. Counting their age would
            // make live stats look older than they are and beat the TV delay.
            if (!isFinal(box.game)) boxFetchedAts.push(box.fetchedAt)
            delete boxscoreRetryAt[g.gameId]
          } catch (err) {
            boxscores[g.gameId] = null
            if (isNotYetAvailable(err)) {
              boxscoreRetryAt[g.gameId] = Date.now() + BOXSCORE_RETRY_MS
              logOncePerGame(g.gameId, "Boxscore not published yet")
            } else {
              console.warn(`Boxscore fetch failed for ${g.gameId}:`, err)
            }
          }
        })
    )

    // 4. Match + deliver (live games go through the TV-delay broadcaster).
    // The data is as old as its oldest boxscore; fall back to "now" otherwise.
    pushFantasySnapshot(
      { state: "ok" },
      matchRosterToGames(cachedRoster!, games, boxscores),
      scoreboardDate,
      immediate,
      boxFetchedAts.length ? Math.min(...boxFetchedAts) : Date.now()
    )
  } catch (e) {
    console.error("Fantasy sync failed", e)
    setFantasyStatus({
      state: "error",
      message: e instanceof Error ? e.message : String(e)
    })
  } finally {
    fantasySyncing = false
    if (fantasyRefreshQueued) {
      // A refresh arrived mid-sync: force a fresh roster and run once more
      fantasyRefreshQueued = false
      cachedRoster = null
      rosterFetchedAt = 0
      fetchFantasyData()
    }
  }
}

// The overlay was turned on. Drops data from before a break, as the bar does.
export const resumeFantasyFeed = () => {
  const last = fantasyBuffer.at(-1)
  // Timestamp 0 is not live data
  if (last?.timestamp && Date.now() - last.timestamp > STALE_MS)
    fantasyBuffer = []
  return fetchFantasyData()
}

// Fantasy broadcaster: same TV-delay selection as the main Statbug broadcaster
export const broadcastFantasy = () => {
  // The simulator pushes its own mock roster; never replay real data over it
  if (simulator.isRunning()) return
  if (!fantasyEnabled()) return
  const delayMs = getLatencyMs()
  const item = pickDelayed(fantasyBuffer, delayMs)
  if (!item) {
    if (fantasyBuffer.length > 0)
      sendToOverlay({ type: "WAITING_FANTASY", delayMs })
    return
  }
  lastBroadcastFantasy = item.payload
  sendToOverlay(item.payload)
}

/**
 * Syncs the roster and scoreboard now (manual ↻ or sidebar mount). Only the
 * button skips the TV delay.
 * Returns the reply for the sidebar.
 */
export const refreshFantasy = (source: unknown) => {
  if (!fantasyEnabled()) {
    return { ok: false }
  }
  // Automatic requests (sidebar mounting in several tabs) are throttled;
  // the manual button always goes through.
  const immediate = source === "manual"
  if (!immediate) {
    if (Date.now() - lastAutoRefreshAt < AUTO_REFRESH_COOLDOWN_MS) {
      return { ok: true, throttled: true }
    }
    lastAutoRefreshAt = Date.now()
  }
  if (fantasySyncing) {
    fantasyRefreshQueued = true
    if (immediate) fantasyImmediateNext = true
  } else {
    cachedRoster = null
    rosterFetchedAt = 0
    fetchFantasyData({ immediate })
  }
  return { ok: true }
}

export const getFantasyMode = () => fantasyDisplayMode

// Latest (TV-delayed) snapshot, for the sidebar to hydrate on mount
export const getLatestFantasy = () =>
  simulator.isRunning() ? simulator.getFantasySnapshot() : lastBroadcastFantasy

// Real fantasy data must not replay over the simulator's mock roster
export const clearFantasyBuffer = () => {
  fantasyBuffer = []
}

// Hands the sidebar back to real polling after a simulation: sets idle, or
// kicks off a real ESPN/NBA fetch if enabled
export const resumeRealFantasy = () => {
  lastStatusKey = ""
  applyFantasySettings({})
}

// Drops everything shown so far, including the mock roster
export const forgetFantasySnapshots = () => {
  lastBroadcastFantasy = null
  fantasyBuffer = []
}

// Applies the saved settings and follows later changes
export const watchFantasySettings = () => {
  try {
    chrome.storage.local.get(["displayMode", "espnConfig"], (result) =>
      applyFantasySettings({
        displayMode: result.displayMode,
        espnConfig: result.espnConfig ?? null
      })
    )
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return
      const next: { displayMode?: unknown; espnConfig?: unknown } = {}
      if (changes.displayMode) next.displayMode = changes.displayMode.newValue
      if (changes.espnConfig)
        next.espnConfig = changes.espnConfig.newValue ?? null
      if (Object.keys(next).length) applyFantasySettings(next)
    })
  } catch (e) {
    console.warn("Storage API not available for fantasy settings", e)
  }
}
