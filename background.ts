import {
  ESPN_TEAM_ID_TO_NBA_TRICODE,
  EspnFetchError,
  fetchEspnRoster
} from "./espn"
import { matchRosterToGames } from "./matcher"
import { simulator } from "./simulator"
import type {
  EspnConfig,
  EspnRosterEntry,
  FantasySnapshot,
  FantasyStatus
} from "./types"

let CURRENT_GAME_ID = ""
let latencyDelayMs = 0
let overlayTargetTabId: number | null = null
// Buffer to store historical API responses so we can artificially delay the broadcast
let dataBuffer: { timestamp: number; payload: any }[] = []

const NBA_CDN_BASE = "https://cdn.nba.com/static/json/liveData"
const NBA_S3_BASE =
  "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData"

const NBA_HEADERS = {
  Accept: "application/json"
}

const DNR_ACTION_MODIFY_HEADERS =
  "modifyHeaders" as chrome.declarativeNetRequest.RuleActionType
const DNR_HEADER_REMOVE =
  "remove" as chrome.declarativeNetRequest.HeaderOperation
const DNR_HEADER_SET = "set" as chrome.declarativeNetRequest.HeaderOperation
const DNR_RESOURCE_XHR =
  "xmlhttprequest" as chrome.declarativeNetRequest.ResourceType

// NBA's CDN can reject extension-origin requests with 403s.
// This MV3 rule makes NBA JSON calls look like they came from nba.com itself.
const setupNbaRequestHeaders = () => {
  const dnr = chrome.declarativeNetRequest
  if (!dnr?.updateDynamicRules) return

  dnr.updateDynamicRules(
    {
      removeRuleIds: [1],
      addRules: [
        {
          id: 1,
          priority: 1,
          action: {
            type: DNR_ACTION_MODIFY_HEADERS,
            requestHeaders: [
              {
                header: "origin",
                operation: DNR_HEADER_REMOVE
              },
              {
                header: "referer",
                operation: DNR_HEADER_SET,
                value: "https://www.nba.com/"
              }
            ]
          },
          condition: {
            regexFilter:
              "^https://(cdn\\.nba\\.com/static/json|nba-prod-us-east-1-mediaops-stats\\.s3\\.amazonaws\\.com/NBA)/",
            resourceTypes: [DNR_RESOURCE_XHR]
          }
        }
      ]
    },
    () => {
      if (chrome.runtime.lastError) {
        console.warn(
          "Unable to configure NBA request headers:",
          chrome.runtime.lastError.message
        )
      }
    }
  )
}

setupNbaRequestHeaders()

// Thrown when every candidate URL failed; keeps the HTTP statuses we saw so
// callers can tell "file not published yet" (403/404) from real failures.
class NbaFetchError extends Error {
  statuses: (number | null)[]
  constructor(message: string, statuses: (number | null)[]) {
    super(message)
    this.statuses = statuses
  }
}

// NBA's CDN returns 403/404 for boxscores that don't exist yet (pre-tip-off).
const isNotYetAvailable = (err: unknown) =>
  err instanceof NbaFetchError &&
  err.statuses.length > 0 &&
  err.statuses.every((s) => s === 403 || s === 404)

// Try the CDN first, then the underlying mediaops bucket if the CDN refuses us.
const fetchJsonFromCandidates = async (urls: string[]) => {
  const errors: string[] = []
  const statuses: (number | null)[] = []

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        headers: NBA_HEADERS
      })

      if (!res.ok) {
        statuses.push(res.status)
        throw new Error(`${res.status} ${res.statusText}`.trim())
      }

      return res.json()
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

const scoreboardUrls = () => [
  `${NBA_CDN_BASE}/scoreboard/todaysScoreboard_00.json`,
  `${NBA_S3_BASE}/scoreboard/todaysScoreboard_00.json`
]

const boxscoreUrls = (gameId: string) => [
  `${NBA_CDN_BASE}/boxscore/boxscore_${gameId}.json`,
  `${NBA_S3_BASE}/boxscore/boxscore_${gameId}.json`
]

const playByPlayUrls = (gameId: string) => [
  `${NBA_CDN_BASE}/playbyplay/playbyplay_${gameId}.json`,
  `${NBA_S3_BASE}/playbyplay/playbyplay_${gameId}.json`
]

const leagueScheduleUrls = () => [
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json",
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json"
]

const parseLeagueScheduleCounts = (data: any): Record<string, number> => {
  const counts: Record<string, number> = {}
  const gameDates = data?.leagueSchedule?.gameDates || []
  for (const gd of gameDates) {
    const rawDate = gd?.gameDate || ""
    const parts = rawDate.split(" ")[0].split("/")
    if (parts.length === 3) {
      const year = parts[2]
      const month = parts[0].padStart(2, "0")
      const day = parts[1].padStart(2, "0")
      const key = `${year}-${month}-${day}`
      const numGames = Array.isArray(gd.games) ? gd.games.length : 0
      counts[key] = numGames
    }
  }
  return counts
}

// Attempt to load saved preferences (game ID and sync delay) when the extension boots up
try {
  chrome.storage.local.get(
    ["selectedGameId", "delaySeconds", "overlayTargetTabId"],
    (result) => {
      if (result.selectedGameId) CURRENT_GAME_ID = result.selectedGameId
      if (result.delaySeconds) latencyDelayMs = result.delaySeconds * 1000
      if (typeof result.overlayTargetTabId === "number") {
        overlayTargetTabId = result.overlayTargetTabId
      }
    }
  )
} catch (e) {
  console.warn("Storage API not available on boot", e)
}

const sendModeToTab = (tabId: number, mode: string) => {
  chrome.tabs
    .sendMessage(tabId, { type: "SET_DISPLAY_MODE", mode })
    .catch(() => {})
}

const clearOtherTabs = (targetTabId: number | null) => {
  chrome.tabs.query({ url: "<all_urls>" }, (tabs) => {
    for (const tab of tabs) {
      if (tab.id && tab.id !== targetTabId) sendModeToTab(tab.id, "off")
    }
  })
}

// Listen for messages coming from the popup or content scripts
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "CHANGE_GAME") {
    CURRENT_GAME_ID = msg.gameId
    dataBuffer = []
    fetchGameData()
  }
  if (msg.type === "SET_LATENCY") {
    latencyDelayMs = msg.seconds * 1000
    chrome.storage.local.set({ delaySeconds: msg.seconds })
  }
  if (msg.type === "SET_DISPLAY_MODE") {
    if (msg.mode === "off") {
      stopSimulation()
    }
    const targetTabId =
      typeof msg.tabId === "number" ? msg.tabId : sender.tab?.id

    if (targetTabId) {
      overlayTargetTabId = msg.mode === "off" ? null : targetTabId
      chrome.storage.local.set({ overlayTargetTabId })
      clearOtherTabs(targetTabId)
      sendModeToTab(targetTabId, msg.mode)
    } else {
      clearOtherTabs(null)
      overlayTargetTabId = null
      chrome.storage.local.set({ overlayTargetTabId: null })
    }
  }

  // Keep schedule fetches in the background worker so host permissions apply.
  if (msg.type === "FETCH_SCHEDULE") {
    fetchJsonFromCandidates(scoreboardUrls())
      .then((data) => {
        sendResponse({ success: true, data: data })
      })
      .catch((err) => {
        console.error("Background Fetch Error:", err)
        sendResponse({ success: false, error: err.message })
      })

    return true // Required to keep the channel open for the async response
  }

  if (msg.type === "FETCH_LEAGUE_SCHEDULE") {
    fetchJsonFromCandidates(leagueScheduleUrls())
      .then((data) => {
        const counts = parseLeagueScheduleCounts(data)
        const now = Date.now()
        chrome.storage.local.set({
          leagueScheduleCounts: counts,
          leagueScheduleFetchedAt: now
        })
        sendResponse({ success: true, counts })
      })
      .catch((err) => {
        console.error("Background League Schedule Error:", err)
        sendResponse({ success: false, error: err.message })
      })

    return true
  }

  // --- Developer Simulation Mode (LAL vs. BOS) ---
  if (msg.type === "START_SIMULATION") {
    const targetTabId =
      typeof msg.tabId === "number" ? msg.tabId : sender.tab?.id

    if (targetTabId) {
      // Keep fantasy/both so the mock sidebar shows straight away; otherwise
      // fall back to the Statbug bar as before.
      const keepMode =
        fantasyDisplayMode === "fantasy" || fantasyDisplayMode === "both"
      overlayTargetTabId = targetTabId
      chrome.storage.local.set(
        keepMode
          ? { overlayTargetTabId }
          : { overlayTargetTabId, displayMode: "statbug" }
      )
      clearOtherTabs(targetTabId)
      sendModeToTab(targetTabId, keepMode ? fantasyDisplayMode : "statbug")
    }

    // Real fantasy data must not replay over the mock roster
    fantasyBuffer = []

    simulator.start((payload) => {
      if (overlayTargetTabId) {
        chrome.tabs.sendMessage(overlayTargetTabId, payload).catch(() => {
          overlayTargetTabId = null
          chrome.storage.local.set({ overlayTargetTabId: null })
        })
      }
      pushSimulatedFantasy()
    })

    sendResponse({ success: true, running: true })
    return true
  }

  if (msg.type === "STOP_SIMULATION") {
    stopSimulation()
    sendResponse({ success: true, running: false })
    return true
  }

  if (msg.type === "GET_SIMULATION_STATUS") {
    sendResponse({ running: simulator.isRunning() })
    return true
  }

  // Latest (TV-delayed) fantasy snapshot, for the sidebar to hydrate on mount
  if (msg.type === "GET_FANTASY") {
    sendResponse({
      snapshot: simulator.isRunning()
        ? simulator.getFantasySnapshot()
        : lastBroadcastFantasy
    })
    return true
  }
})

// Helper function to extract and format stats for the 5 players currently on the court
const getOnCourtPlayers = (team: any) => {
  return team.players
    .filter((p: any) => p.oncourt === "1")
    .slice(0, 5)
    .map((p: any) => ({
      id: p.personId,
      name: p.nameI,
      // Jersey number shown as a small badge next to the name
      number: p.jerseyNum || "",
      position: p.position || "",
      pts: p.statistics.points,
      reb: p.statistics.reboundsTotal,
      ast: p.statistics.assists,
      fouls: p.statistics.foulsPersonal,
      min:
        p.statistics.minutesCalculated?.replace("PT", "").replace("M", "") ??
        "0",
      fgm: p.statistics.fieldGoalsMade,
      fga: p.statistics.fieldGoalsAttempted,
      tpm: p.statistics.threePointersMade,
      tpa: p.statistics.threePointersAttempted,
      ftm: p.statistics.freeThrowsMade,
      fta: p.statistics.freeThrowsAttempted,
      oreb: p.statistics.reboundsOffensive,
      stl: p.statistics.steals,
      blk: p.statistics.blocks,
      tov: p.statistics.turnovers,
      plusMinus: p.statistics.plusMinusPoints
    }))
}

// Helper to build team-level stats for the team stats drawer
const getTeamStats = (team: any) => ({
  fgm: team.statistics.fieldGoalsMade,
  fga: team.statistics.fieldGoalsAttempted,
  fgPct: team.statistics.fieldGoalsPercentage
    ? `${(team.statistics.fieldGoalsPercentage * 100).toFixed(1)}%`
    : "-",
  tpm: team.statistics.threePointersMade,
  tpa: team.statistics.threePointersAttempted,
  tpPct: team.statistics.threePointersPercentage
    ? `${(team.statistics.threePointersPercentage * 100).toFixed(1)}%`
    : "-",
  ftm: team.statistics.freeThrowsMade,
  fta: team.statistics.freeThrowsAttempted,
  ftPct: team.statistics.freeThrowsPercentage
    ? `${(team.statistics.freeThrowsPercentage * 100).toFixed(1)}%`
    : "-",
  reb: team.statistics.reboundsTotal,
  oreb: team.statistics.reboundsOffensive,
  dreb: team.statistics.reboundsDefensive,
  ast: team.statistics.assists,
  tov: team.statistics.turnovers,
  stl: team.statistics.steals,
  blk: team.statistics.blocks,
  pitp: team.statistics.pointsInThePaint,
  fastBreak: team.statistics.pointsFastBreak,
  secondChance: team.statistics.pointsSecondChance,
  benchPts: team.statistics.benchPoints,
  foulsTeam: team.statistics.foulsTeam
})

// Main function to pull live data from NBA's static CDN
const fetchGameData = async () => {
  if (simulator.isRunning() || !CURRENT_GAME_ID) return

  try {
    const boxData = await fetchJsonFromCandidates(boxscoreUrls(CURRENT_GAME_ID))
    const game = boxData.game

    let actions: any[] = []
    try {
      const pbpData = await fetchJsonFromCandidates(
        playByPlayUrls(CURRENT_GAME_ID)
      )
      actions = pbpData.game?.actions || []
    } catch (e) {
      console.warn("PBP not available")
    }

    // Grab the last 5 plays with descriptions for the play-by-play ticker
    const recentPlays: { text: string; clock: string; period: number }[] = []
    for (let i = actions.length - 1; i >= 0 && recentPlays.length < 5; i--) {
      const a = actions[i]
      if (a.description) {
        recentPlays.push({
          text: a.description,
          // Game clock at the time the play happened
          clock: a.clock || "",
          period: a.period || 0
        })
      }
    }

    const latestPlay = recentPlays[0] || {
      text:
        game.gameStatus === 1
          ? "Awaiting tip-off..."
          : "Waiting for play data...",
      clock: "",
      period: 0
    }

    const payload = {
      type: "UPDATE_BOXSCORE",
      clock: game.gameClock,
      period: game.period,
      gameStatus: game.gameStatus,
      // Most recent play for the ticker
      latestPlay: latestPlay.text,
      latestPlayClock: latestPlay.clock,
      latestPlayPeriod: latestPlay.period,
      awayTeam: {
        score: game.awayTeam.score,
        tricode: game.awayTeam.teamTricode,
        name: game.awayTeam.teamName,
        timeouts: game.awayTeam.timeoutsRemaining,
        fouls: game.awayTeam.statistics.foulsTeam,
        inBonus: game.awayTeam.inBonus == 1,
        onCourt: getOnCourtPlayers(game.awayTeam),
        // Full team stats for the slide-down drawer
        teamStats: getTeamStats(game.awayTeam)
      },
      homeTeam: {
        score: game.homeTeam.score,
        tricode: game.homeTeam.teamTricode,
        name: game.homeTeam.teamName,
        timeouts: game.homeTeam.timeoutsRemaining,
        fouls: game.homeTeam.statistics.foulsTeam,
        inBonus: game.homeTeam.inBonus == 1,
        onCourt: getOnCourtPlayers(game.homeTeam),
        teamStats: getTeamStats(game.homeTeam)
      }
    }

    dataBuffer.push({ timestamp: Date.now(), payload })
    if (dataBuffer.length > 120) dataBuffer.shift()
  } catch (e) {
    if (isNotYetAvailable(e)) {
      // Boxscore file isn't published yet (pre-tip-off): not an error
      logOncePerGame(CURRENT_GAME_ID, "Boxscore not published yet")
    } else {
      console.error("Boxscore fetch failed", e)
    }
  }
}

// Broadcaster: runs every second, applies the user's latency delay
setInterval(() => {
  if (simulator.isRunning()) return
  if (dataBuffer.length === 0) return
  const targetTime = Date.now() - latencyDelayMs
  let closestPayload = dataBuffer[0].payload
  let smallestDiff = Infinity
  for (const item of dataBuffer) {
    const diff = Math.abs(item.timestamp - targetTime)
    if (diff < smallestDiff) {
      smallestDiff = diff
      closestPayload = item.payload
    }
  }
  if (overlayTargetTabId) {
    chrome.tabs.sendMessage(overlayTargetTabId, closestPayload).catch(() => {
      overlayTargetTabId = null
      chrome.storage.local.set({ overlayTargetTabId: null })
    })
  }
}, 1000)

fetchGameData()
setInterval(fetchGameData, 5000)

// ── ESPN Fantasy roster sync (Phase 3) ──────────────────────────────────────

const BOXSCORE_RETRY_MS = 15000
const boxscoreRetryAt: Record<string, number> = {}
const loggedGames = new Set<string>()
const logOncePerGame = (gameId: string, message: string) => {
  if (loggedGames.has(gameId)) return
  loggedGames.add(gameId)
  console.debug(`[Statbug] ${message} (game ${gameId}); will keep retrying.`)
}

const ROSTER_TTL_MS = 5 * 60 * 1000

let fantasyDisplayMode = "statbug"
let fantasyConfig: EspnConfig | null = null
let cachedRoster: EspnRosterEntry[] | null = null
let rosterFetchedAt = 0
let rosterConfigKey = ""
let fantasySyncing = false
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

// ── Simulator handoff: mock fantasy data replaces ESPN/NBA while simulating ──

// Sends the current mock roster to the overlay tab (no TV delay, like the
// simulated main game). No-op unless the mode shows the sidebar.
const pushSimulatedFantasy = () => {
  if (!simulator.isRunning()) return
  if (fantasyDisplayMode !== "fantasy" && fantasyDisplayMode !== "both") return
  const snapshot = simulator.getFantasySnapshot()
  lastBroadcastFantasy = snapshot
  setFantasyStatus({ state: "ok" })
  if (overlayTargetTabId) {
    chrome.tabs.sendMessage(overlayTargetTabId, snapshot).catch(() => {
      overlayTargetTabId = null
      chrome.storage.local.set({ overlayTargetTabId: null })
    })
  }
}

// Stops the simulator and cleanly hands the sidebar back to real polling
const stopSimulation = () => {
  const wasRunning = simulator.isRunning()
  const tabId = overlayTargetTabId
  simulator.stop()
  if (!wasRunning) return

  lastBroadcastFantasy = null
  fantasyBuffer = []
  if (tabId) {
    chrome.tabs.sendMessage(tabId, { type: "RESET_FANTASY" }).catch(() => {})
  }
  // Re-evaluate: sets idle, or kicks off a real ESPN/NBA fetch if enabled
  lastStatusKey = ""
  applyFantasySettings({})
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

const pushFantasySnapshot = (
  status: FantasyStatus,
  players: FantasySnapshot["players"]
) => {
  setFantasyStatus(status)
  fantasyBuffer.push({
    timestamp: Date.now(),
    payload: { type: "UPDATE_FANTASY", status, players, updatedAt: Date.now() }
  })
  if (fantasyBuffer.length > 120) fantasyBuffer.shift()
}

// Pulls today's scoreboard + boxscores and matches them to the active roster
const fetchFantasyData = async () => {
  if (fantasySyncing || simulator.isRunning() || !fantasyEnabled()) return
  fantasySyncing = true

  try {
    // 1. Roster (cached, refreshed every few minutes)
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
          pushFantasySnapshot(status, [])
          return
        }
        setFantasyStatus(status) // keep serving the cached roster
      }
    }

    // 2. Today's games
    const scoreboard = await fetchJsonFromCandidates(scoreboardUrls())
    const games: any[] = scoreboard?.scoreboard?.games || []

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
            const box = await fetchJsonFromCandidates(boxscoreUrls(g.gameId))
            boxscores[g.gameId] = box?.game ?? null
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

    // 4. Match + buffer (delivered through the TV-delay broadcaster below)
    pushFantasySnapshot(
      { state: "ok" },
      matchRosterToGames(cachedRoster!, games, boxscores)
    )
  } catch (e) {
    console.error("Fantasy sync failed", e)
    setFantasyStatus({
      state: "error",
      message: e instanceof Error ? e.message : String(e)
    })
  } finally {
    fantasySyncing = false
  }
}

// Fantasy broadcaster: same TV-delay logic as the main Statbug broadcaster
setInterval(() => {
  // The simulator pushes its own mock roster; never replay real data over it
  if (simulator.isRunning()) return
  if (fantasyBuffer.length === 0 || !fantasyEnabled()) return
  const targetTime = Date.now() - latencyDelayMs
  let closest = fantasyBuffer[0].payload
  let smallestDiff = Infinity
  for (const item of fantasyBuffer) {
    const diff = Math.abs(item.timestamp - targetTime)
    if (diff < smallestDiff) {
      smallestDiff = diff
      closest = item.payload
    }
  }
  lastBroadcastFantasy = closest
  if (overlayTargetTabId) {
    chrome.tabs.sendMessage(overlayTargetTabId, closest).catch(() => {
      overlayTargetTabId = null
      chrome.storage.local.set({ overlayTargetTabId: null })
    })
  }
}, 1000)

fetchFantasyData()
setInterval(fetchFantasyData, 5000)
