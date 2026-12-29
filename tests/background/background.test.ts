import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  bootBackground,
  ESPN_CONFIG,
  espnLeague,
  json,
  liveRoutes,
  scoreboard
} from "../helpers/background"
import { createChromeMock } from "../helpers/chrome"
import { nbaBoxscoreGame, nbaGame } from "../helpers/factories"

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

const gameWithScore = (score: number, overrides = {}) => {
  const game = nbaBoxscoreGame(overrides)
  game.homeTeam.score = score
  return { game }
}

const watching = {
  selectedGameId: "G1",
  overlayTargetTabId: 1,
  displayMode: "statbug"
}
const fantasyOn = {
  overlayTargetTabId: 1,
  displayMode: "fantasy",
  espnConfig: ESPN_CONFIG
}

// The first poll runs before the saved game has loaded from storage, so a
// restarted worker fetches it on the next poll, 5 seconds later
const bootWatching = async (options: Parameters<typeof bootBackground>[0]) => {
  const background = await bootBackground(options)
  await tick(5000)
  return background
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T20:00:00Z") })
  for (const level of ["debug", "warn", "error"] as const)
    vi.spyOn(console, level).mockImplementation(() => {})
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe("startup", () => {
  it("rewrites headers only for the extension's own NBA requests", async () => {
    const { chrome } = await bootBackground()
    const [{ addRules }] =
      chrome.declarativeNetRequest.updateDynamicRules.mock.calls[0]
    const { condition } = addRules[0]
    expect(condition.initiatorDomains).toEqual(["statbug-test-id"])

    const filter = new RegExp(condition.regexFilter)
    expect(filter.test("https://cdn.nba.com/static/json/liveData/x.json")).toBe(
      true
    )
    expect(
      filter.test(
        "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/x.json"
      )
    ).toBe(true)
    expect(filter.test("https://www.nba.com/watch")).toBe(false)
  })

  it("answers keepalive pings and polls again when the alarm fires", async () => {
    const { chrome, requests } = await bootWatching({
      stored: watching,
      routes: liveRoutes()
    })
    expect(chrome.alarms.create).toHaveBeenCalledWith("statbug-keepalive", {
      periodInMinutes: 1
    })

    let onPortMessage: (m: any) => void = () => {}
    const postMessage = vi.fn()
    chrome.runtime.onConnect.emit({
      name: "statbug-keepalive",
      onMessage: { addListener: (fn: any) => (onPortMessage = fn) },
      postMessage
    })
    onPortMessage({ type: "PING" })
    expect(postMessage).toHaveBeenCalledWith({ type: "PONG" })

    await tick(3000)
    const before = requests("boxscore_G1").length
    chrome.alarms.onAlarm.emit({ name: "statbug-keepalive" })
    await tick(0)
    expect(requests("boxscore_G1").length).toBe(before + 1)
  })
})

describe("selected game feed", () => {
  it("sends the boxscore to the target tab only", async () => {
    const { sent } = await bootWatching({
      stored: watching,
      routes: {
        ...liveRoutes(),
        playbyplay_G1: {
          game: {
            actions: [
              { description: "Old play", clock: "PT05M00.00S", period: 3 },
              { description: "New play", clock: "PT04M20.00S", period: 3 },
              { actionType: "substitution" }
            ]
          }
        }
      }
    })
    await tick(1000)
    expect(sent("UPDATE_BOXSCORE", 2)).toEqual([])
    const [payload] = sent("UPDATE_BOXSCORE", 1)
    expect(payload).toMatchObject({
      clock: "PT04M12.00S",
      period: 3,
      gameStatus: 2,
      latestPlay: "New play",
      latestPlayClock: "PT04M20.00S",
      awayTeam: { tricode: "BOS", score: 80, inBonus: false, timeouts: 4 },
      homeTeam: {
        tricode: "LAL",
        score: 82,
        teamStats: { fgPct: "45.7%", tpPct: "-", ftPct: "100.0%" }
      }
    })
    // Only on-court players are included
    expect(payload.homeTeam.onCourt.map((p: any) => p.name)).toEqual([
      "L. James"
    ])
    expect(payload.homeTeam.onCourt[0]).toMatchObject({
      id: 2544,
      pts: 25,
      min: "10"
    })
  })

  it("polls every 5 seconds and re-sends the same snapshot in between", async () => {
    const { sent, requests } = await bootWatching({
      stored: watching,
      routes: liveRoutes()
    })
    expect(requests("boxscore_G1")).toHaveLength(1)
    await tick(4000)
    expect(requests("boxscore_G1")).toHaveLength(1)
    const stamps = sent("UPDATE_BOXSCORE").map((m) => m.fetchedAt)
    expect(stamps).toHaveLength(4)
    expect(new Set(stamps).size).toBe(1)
    await tick(1000)
    expect(requests("boxscore_G1")).toHaveLength(2)
  })

  it("does nothing without a selected game", async () => {
    const { fetchMock, sent } = await bootBackground({
      stored: { overlayTargetTabId: 1 }
    })
    await tick(10000)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(sent("UPDATE_BOXSCORE")).toEqual([])
  })

  it.each([
    [1, "Awaiting tip-off..."],
    [2, "Waiting for play data..."]
  ])("fills in play text for game status %d", async (gameStatus, text) => {
    const { sent } = await bootWatching({
      stored: watching,
      routes: { boxscore_G1: { game: nbaBoxscoreGame({ gameStatus }) } }
    })
    await tick(1000)
    expect(sent("UPDATE_BOXSCORE")[0].latestPlay).toBe(text)
  })

  it("falls back to S3 when the CDN refuses the request", async () => {
    const { sent, requests } = await bootWatching({
      stored: watching,
      routes: { "cdn.nba.com": json({}, 403), ...liveRoutes() }
    })
    await tick(1000)
    expect(requests("boxscore_G1").map((u) => new URL(u).hostname)).toEqual([
      "cdn.nba.com",
      "nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com"
    ])
    expect(sent("UPDATE_BOXSCORE")).toHaveLength(1)
  })

  it("falls back to S3 when the CDN returns invalid JSON", async () => {
    const { sent } = await bootWatching({
      stored: watching,
      routes: { "cdn.nba.com": new Response("<html>"), ...liveRoutes() }
    })
    await tick(1000)
    expect(sent("UPDATE_BOXSCORE")).toHaveLength(1)
  })

  it("keeps showing the last snapshot when a poll fails", async () => {
    const { routes, sent } = await bootWatching({
      stored: watching,
      routes: liveRoutes()
    })
    routes.boxscore_G1 = json({}, 500)
    await tick(6000)
    expect(sent("UPDATE_BOXSCORE")).toHaveLength(6)
  })

  it("holds data back by the TV delay", async () => {
    const { routes, sent, send, store } = await bootWatching({
      stored: watching,
      routes: { ...liveRoutes(), boxscore_G1: gameWithScore(82) }
    })
    await send({ type: "SET_LATENCY", seconds: 8 })
    expect(store.delaySeconds).toBe(8)
    routes.boxscore_G1 = gameWithScore(85)
    const latestScore = () => sent("UPDATE_BOXSCORE").at(-1).homeTeam.score

    await tick(12000) // the new score was fetched at t=5s, so it shows at 13s
    expect(latestScore()).toBe(82)
    await tick(2000)
    expect(latestScore()).toBe(85)
  })

  it("keeps a new delay and tab that arrive while the saved ones load", async () => {
    vi.resetModules()
    const { chrome, store } = createChromeMock({
      ...watching,
      delaySeconds: 10
    })
    vi.stubGlobal("chrome", chrome)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({}, 404))
    )
    // Storage answers with what was saved when it was asked
    const saved = { ...store }
    chrome.storage.local.get.mockImplementation(
      (_keys: any, cb: any) => void setTimeout(() => cb(saved), 5)
    )
    await import("~background")
    const send = (msg: any) => chrome.runtime.onMessage.emit(msg, {}, vi.fn())
    send({ type: "SET_LATENCY", seconds: 40 })
    send({ type: "SET_DISPLAY_MODE", mode: "off", tabId: 1 })
    await tick(10)
    const { getLatencyMs } = await import("~background/tv-delay")
    const { getOverlayTab } = await import("~background/overlay-tab")
    expect(getLatencyMs()).toBe(40000)
    expect(getOverlayTab()).toBeNull()
  })

  it("limits a delay that is longer than the history it keeps", async () => {
    const { send, store, sent } = await bootWatching({
      stored: { ...watching, delaySeconds: 900 },
      routes: liveRoutes()
    })
    await tick(125000)
    expect(sent("UPDATE_BOXSCORE").length).toBeGreaterThan(0)
    await send({ type: "SET_LATENCY", seconds: 900 })
    expect(store.delaySeconds).toBe(120)
  })

  it("shows nothing until the saved TV delay has passed", async () => {
    const { routes, sent } = await bootWatching({
      stored: { ...watching, delaySeconds: 30 },
      routes: { ...liveRoutes(), boxscore_G1: gameWithScore(82) }
    })
    routes.boxscore_G1 = gameWithScore(85)
    await tick(29000)
    expect(sent("UPDATE_BOXSCORE")).toEqual([])
    expect(sent("WAITING_BOXSCORE").at(-1)).toEqual({
      type: "WAITING_BOXSCORE",
      delayMs: 30000
    })
    await tick(2000)
    expect(sent("UPDATE_BOXSCORE").at(-1).homeTeam.score).toBe(82)
  })

  it("never sends data newer than the TV delay when switching games", async () => {
    const { send, chrome } = await bootWatching({
      stored: { ...watching, delaySeconds: 10 },
      routes: { ...liveRoutes(), boxscore_G2: gameWithScore(11) }
    })
    await tick(20000)
    const ages: number[] = []
    const types: string[] = []
    chrome.tabs.sendMessage.mockImplementation(async (_tab, msg) => {
      if (types.at(-1) !== msg.type) types.push(msg.type)
      if (msg.type === "UPDATE_BOXSCORE") ages.push(Date.now() - msg.fetchedAt)
    })
    await send({ type: "CHANGE_GAME", gameId: "G2" })
    await tick(30000)
    expect(types).toEqual([
      "RESET_BOXSCORE",
      "WAITING_BOXSCORE",
      "UPDATE_BOXSCORE"
    ])
    expect(Math.min(...ages)).toBeGreaterThanOrEqual(10000)
  })

  it("carries on when the same game is picked again", async () => {
    const { send, sent, chrome } = await bootWatching({
      stored: { ...watching, delaySeconds: 10 },
      routes: liveRoutes()
    })
    await tick(20000)
    chrome.tabs.sendMessage.mockClear()
    await send({ type: "CHANGE_GAME", gameId: "G1" })
    await tick(3000)
    expect(sent("UPDATE_BOXSCORE")).toHaveLength(3)
    expect(sent("RESET_BOXSCORE")).toEqual([])
    expect(sent("WAITING_BOXSCORE")).toEqual([])
  })

  it("switches games without replaying the old one", async () => {
    const { sent, send, chrome } = await bootWatching({
      stored: watching,
      routes: { ...liveRoutes(), boxscore_G2: gameWithScore(11) }
    })
    await tick(1000)
    chrome.tabs.sendMessage.mockClear()
    await send({ type: "CHANGE_GAME", gameId: "G2" })
    await tick(3000)
    expect(
      new Set(sent("UPDATE_BOXSCORE").map((m) => m.homeTeam.score))
    ).toEqual(new Set([11]))
  })

  it("ignores an old game's response that arrives late", async () => {
    const { sent, send, chrome, routes } = await bootWatching({
      stored: watching,
      routes: { ...liveRoutes(), boxscore_G2: gameWithScore(11) }
    })
    routes.boxscore_G1 = () =>
      new Promise((resolve) =>
        setTimeout(() => resolve(gameWithScore(82)), 2500)
      )
    await tick(5000) // starts the slow poll
    await send({ type: "CHANGE_GAME", gameId: "G2" })
    chrome.tabs.sendMessage.mockClear()
    await tick(4000)
    expect(
      new Set(sent("UPDATE_BOXSCORE").map((m) => m.homeTeam.score))
    ).toEqual(new Set([11]))
  })
})

describe("overlay tab targeting", () => {
  it("targets one tab and turns the others off", async () => {
    const { send, sent, store } = await bootBackground()
    await send({ type: "SET_DISPLAY_MODE", mode: "both", tabId: 2 })
    expect(store.overlayTargetTabId).toBe(2)
    expect(sent("SET_DISPLAY_MODE", 2).map((m) => m.mode)).toEqual(["both"])
    expect(sent("SET_DISPLAY_MODE", 1).map((m) => m.mode)).toEqual(["off"])
  })

  it("uses the sender's tab when none is given", async () => {
    const { send, store } = await bootBackground()
    await send(
      { type: "SET_DISPLAY_MODE", mode: "statbug" },
      { tab: { id: 1 } }
    )
    expect(store.overlayTargetTabId).toBe(1)
  })

  it("clears the target when turned off", async () => {
    const { send, store } = await bootBackground({ stored: watching })
    await send({ type: "SET_DISPLAY_MODE", mode: "off", tabId: 1 })
    expect(store.overlayTargetTabId).toBeNull()
  })

  it("turns every tab off when there is no tab to target", async () => {
    const { send, sent, store } = await bootBackground({ stored: watching })
    await send({ type: "SET_DISPLAY_MODE", mode: "statbug" })
    expect(sent("SET_DISPLAY_MODE").map((m) => m.mode)).toEqual(["off", "off"])
    expect(store.overlayTargetTabId).toBeNull()
  })

  it("reports the mode for the overlay tab, and off everywhere else", async () => {
    const { send } = await bootBackground({
      stored: { overlayTargetTabId: 1, displayMode: "both" }
    })
    const mode = async (msg: any, sender?: any) =>
      (await send({ type: "GET_DISPLAY_MODE", ...msg }, sender)).mode
    expect(await mode({ tabId: 1 })).toBe("both")
    expect(await mode({ tabId: 2 })).toBe("off")
    expect(await mode({}, { tab: { id: 1 } })).toBe("both")
    expect(await mode({}, { tab: { id: 2 } })).toBe("off")
    expect(await mode({})).toBe("off")
  })

  it("is off in every tab when no tab is chosen", async () => {
    const { send } = await bootBackground({ stored: { displayMode: "both" } })
    const reply = await send({ type: "GET_DISPLAY_MODE", tabId: 1 })
    expect(reply).toEqual({ mode: "off" })
  })

  it("reports off where the overlay cannot run", async () => {
    const { send, chrome, store } = await bootBackground({
      stored: { overlayTargetTabId: 1, displayMode: "both" }
    })
    chrome.tabs.sendMessage.mockRejectedValue(new Error("no receiver"))
    const reply = await send({ type: "GET_DISPLAY_MODE", tabId: 1 })
    expect(reply).toEqual({ mode: "off" })
    expect(store.overlayTargetTabId).toBe(1)
  })

  it("carries on after the overlay's tab is slow to refresh", async () => {
    const { chrome, store, sent } = await bootWatching({
      stored: watching,
      routes: liveRoutes()
    })
    chrome.tabs.sendMessage.mockRejectedValue(new Error("no receiver"))
    await tick(8000)
    expect(store.overlayTargetTabId).toBe(1)
    chrome.tabs.sendMessage.mockReset().mockResolvedValue(undefined)
    await tick(2000)
    expect(sent("UPDATE_BOXSCORE")).toHaveLength(2)
  })

  it("forgets a target tab that has been closed", async () => {
    const { chrome, store } = await bootWatching({
      stored: watching,
      routes: liveRoutes()
    })
    chrome.tabs.sendMessage.mockRejectedValue(new Error("no tab"))
    chrome.tabs.get.mockRejectedValue(new Error("no tab"))
    await tick(3000)
    expect(store.overlayTargetTabId).toBeNull()
    expect(chrome.tabs.sendMessage).toHaveBeenCalledTimes(1)
  })
})

describe("downloads", () => {
  const on = (mode: string, tabId = 1) => ({
    type: "SET_DISPLAY_MODE",
    mode,
    tabId
  })
  const everything = { ...fantasyOn, displayMode: "both", selectedGameId: "G1" }

  it.each([
    ["no tab has the overlay", { ...everything, overlayTargetTabId: null }],
    ["the overlay is off", { ...everything, displayMode: "off" }]
  ])("stop while %s", async (_when, stored) => {
    const { fetchMock } = await bootBackground({
      stored,
      routes: liveRoutes()
    })
    await tick(60000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("skip the selected game while only the sidebar is showing", async () => {
    const { requests } = await bootWatching({
      stored: { ...everything, displayMode: "fantasy" },
      routes: liveRoutes()
    })
    await tick(20000)
    expect(requests("playbyplay")).toEqual([])
    expect(requests("todaysScoreboard").length).toBeGreaterThan(3)
  })

  it("stop when the overlay's tab is closed, even with nothing to send", async () => {
    const { chrome, fetchMock, store } = await bootWatching({
      stored: watching
    })
    expect(fetchMock).toHaveBeenCalled()
    chrome.tabs.onRemoved.emit(2)
    expect(store.overlayTargetTabId).toBe(1)
    chrome.tabs.onRemoved.emit(1)
    expect(store.overlayTargetTabId).toBeNull()
    fetchMock.mockClear()
    await tick(20000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("start as soon as the overlay is turned on", async () => {
    const { chrome, send, sent, requests } = await bootWatching({
      stored: { ...everything, overlayTargetTabId: null },
      routes: liveRoutes()
    })
    chrome.storage.local.set({ displayMode: "both" })
    await send(on("both"))
    await tick(1000)
    expect(requests("playbyplay_G1")).toHaveLength(1)
    expect(sent("UPDATE_BOXSCORE")).toHaveLength(1)
    expect(sent("UPDATE_FANTASY").length).toBeGreaterThan(0)
  })

  it("stop and start with the display mode", async () => {
    const { send, requests } = await bootWatching({
      stored: watching,
      routes: liveRoutes()
    })
    await send(on("off"))
    const before = requests("G1").length
    await tick(30000)
    expect(requests("G1")).toHaveLength(before)
    await send(on("statbug"))
    await tick(10000)
    expect(requests("playbyplay_G1").length).toBeGreaterThanOrEqual(4)
  })

  it("do not show old data after a break, and respect the TV delay", async () => {
    const { routes, send, chrome } = await bootWatching({
      stored: { ...watching, delaySeconds: 10 },
      routes: { ...liveRoutes(), boxscore_G1: gameWithScore(82) }
    })
    await tick(15000)
    await send(on("off"))
    await tick(600000)
    routes.boxscore_G1 = gameWithScore(99)
    const shown: [number, number][] = []
    chrome.tabs.sendMessage.mockImplementation(async (_tab, msg) => {
      if (msg.type === "UPDATE_BOXSCORE")
        shown.push([msg.homeTeam.score, Date.now() - msg.fetchedAt])
    })
    await send(on("statbug"))
    await tick(30000)
    expect(new Set(shown.map(([score]) => score))).toEqual(new Set([99]))
    expect(Math.min(...shown.map(([, age]) => age))).toBeGreaterThanOrEqual(
      10000
    )
  })

  it("slow to once a minute when the game is over, and still show it", async () => {
    const { routes, requests, sent } = await bootWatching({
      stored: watching,
      routes: liveRoutes()
    })
    routes.boxscore_G1 = gameWithScore(101, { gameStatus: 3 })
    await tick(10000)
    const before = requests("G1").length
    await tick(120000)
    // Two rounds of boxscore and play-by-play
    expect(requests("G1").length - before).toBe(4)
    expect(sent("UPDATE_BOXSCORE").at(-1)).toMatchObject({
      gameStatus: 3,
      homeTeam: { score: 101 }
    })
  })

  it("forget a saved tab that no longer exists after a restart", async () => {
    vi.resetModules()
    const { chrome, store } = createChromeMock(watching)
    chrome.tabs.get.mockRejectedValue(new Error("no tab"))
    vi.stubGlobal("chrome", chrome)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({}, 404))
    )
    await import("~background")
    await tick(0)
    expect(store.overlayTargetTabId).toBeNull()
  })

  it("keep live fantasy stats behind the TV delay when another game is over", async () => {
    // LeBron's game is live; Tatum's finished and is cached for a minute
    const league = espnLeague()
    league.teams[0].roster.entries.push({
      lineupSlotId: 0,
      playerPoolEntry: {
        player: { id: 2, fullName: "Jamal Murray", proTeamId: 7 }
      }
    })
    const { chrome, routes } = await bootBackground({
      stored: { ...fantasyOn, delaySeconds: 20 },
      routes: {
        ...liveRoutes(),
        "fantasy.espn.com": league,
        todaysScoreboard: scoreboard([
          nbaGame(),
          nbaGame({
            gameId: "G9",
            gameStatus: 3,
            homeTeam: { teamTricode: "DEN" },
            awayTeam: { teamTricode: "PHX" }
          })
        ]),
        boxscore_G9: { game: nbaBoxscoreGame({ gameStatus: 3 }) }
      }
    })
    const first = vi.fn()
    chrome.tabs.sendMessage.mockImplementation(async (_tab, msg) => {
      if (msg.type === "UPDATE_FANTASY" && msg.players[0].fpts === 40)
        first(Date.now())
    })
    await tick(40000)
    const updated = nbaBoxscoreGame()
    updated.homeTeam.players[0].statistics.points = 40
    routes.boxscore_G1 = { game: updated }
    const changedAt = Date.now()
    await tick(40000)
    expect(first).toHaveBeenCalled()
    expect(first.mock.calls[0][0] - changedAt).toBeGreaterThanOrEqual(20000)
  })
})

describe("schedule messages", () => {
  it("returns today's scoreboard", async () => {
    const { send } = await bootBackground({ routes: liveRoutes() })
    expect(await send({ type: "FETCH_SCHEDULE" })).toEqual({
      success: true,
      data: scoreboard()
    })
  })

  it("reports a failure", async () => {
    const { send } = await bootBackground()
    expect(await send({ type: "FETCH_SCHEDULE" })).toMatchObject({
      success: false,
      error: expect.stringContaining("404")
    })
    expect(await send({ type: "FETCH_LEAGUE_SCHEDULE" })).toMatchObject({
      success: false
    })
  })

  it("gets the league schedule from S3 when the CDN refuses", async () => {
    const { send } = await bootBackground({
      routes: {
        "cdn.nba.com": () => json({}, 403),
        "amazonaws.com/NBA/staticData/scheduleLeagueV2_1.json": {
          leagueSchedule: {
            gameDates: [{ gameDate: "12/28/2026 00:00:00", games: [{}] }]
          }
        }
      }
    })
    expect(await send({ type: "FETCH_LEAGUE_SCHEDULE" })).toEqual({
      success: true,
      schedule: { "2026-12-28": [{ away: "TBD", home: "TBD", startsAt: "" }] }
    })
  })

  it("counts and caches league games by date", async () => {
    const { send, store } = await bootBackground({
      routes: {
        "scheduleLeagueV2_1.json": {
          leagueSchedule: {
            gameDates: [
              { gameDate: "1/5/2027 00:00:00", games: [{}, {}] },
              { gameDate: "12/28/2026 00:00:00" },
              { gameDate: "bad" }
            ]
          }
        }
      }
    })
    const tbd = { away: "TBD", home: "TBD", startsAt: "" }
    const schedule = { "2027-01-05": [tbd, tbd], "2026-12-28": [] }
    expect(await send({ type: "FETCH_LEAGUE_SCHEDULE" })).toEqual({
      success: true,
      schedule
    })
    expect(store.leagueSchedule).toEqual(schedule)
    expect(store.leagueScheduleFetchedAt).toBe(Date.now())
  })
})

describe("fantasy feed", () => {
  it("matches the roster to today's games", async () => {
    const { sent, send, store } = await bootBackground({
      stored: fantasyOn,
      routes: liveRoutes()
    })
    await tick(1000)
    const snapshot = sent("UPDATE_FANTASY", 1).at(-1)
    expect(snapshot).toMatchObject({
      status: { state: "ok" },
      scoreboardDate: "2026-12-28",
      players: [{ name: "LeBron James", status: "live", fpts: 25 }]
    })
    expect(store.fantasyStatus).toEqual({ state: "ok" })
    expect(await send({ type: "GET_FANTASY" })).toEqual({ snapshot })
  })

  it.each([
    ["statbug mode", { ...fantasyOn, displayMode: "statbug" }],
    ["no ESPN team", { ...fantasyOn, espnConfig: null }]
  ])("makes no requests with %s", async (_label, stored) => {
    const { fetchMock, store } = await bootBackground({
      stored,
      routes: liveRoutes()
    })
    await tick(6000)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(store.fantasyStatus).toEqual({ state: "idle" })
  })

  it("starts when the user switches to fantasy mode", async () => {
    const { chrome, sent } = await bootBackground({
      stored: { ...fantasyOn, displayMode: "statbug" },
      routes: liveRoutes()
    })
    chrome.storage.local.set({ displayMode: "both" })
    await tick(1000)
    expect(sent("UPDATE_FANTASY").length).toBeGreaterThan(0)
  })

  it("shares each boxscore request with the selected game", async () => {
    const { requests, sent } = await bootWatching({
      stored: { ...fantasyOn, displayMode: "both", selectedGameId: "G1" },
      routes: liveRoutes()
    })
    const before = requests("boxscore_G1").length
    await tick(5000) // one poll, which updates both feeds
    expect(requests("boxscore_G1")).toHaveLength(before + 1)
    expect(sent("UPDATE_BOXSCORE").length).toBeGreaterThan(0)
    expect(sent("UPDATE_FANTASY").length).toBeGreaterThan(0)
  })

  it("only fetches boxscores for started games with a roster player", async () => {
    const other = nbaGame({
      gameId: "G9",
      homeTeam: { teamTricode: "DEN" },
      awayTeam: { teamTricode: "PHX" }
    })
    const pregame = await bootBackground({
      stored: fantasyOn,
      routes: {
        ...liveRoutes(),
        todaysScoreboard: scoreboard([nbaGame({ gameStatus: 1 }), other])
      }
    })
    expect(pregame.requests("boxscore_")).toEqual([])
    expect(pregame.sent("UPDATE_FANTASY")[0].players).toHaveLength(1)
  })

  it("caches the roster for a minute", async () => {
    const { requests } = await bootBackground({
      stored: fantasyOn,
      routes: liveRoutes()
    })
    await tick(59000)
    expect(requests("espn.com")).toHaveLength(1)
    await tick(7000)
    expect(requests("espn.com")).toHaveLength(2)
  })

  it("refetches the roster when the ESPN team changes", async () => {
    const { chrome, requests } = await bootBackground({
      stored: fantasyOn,
      routes: liveRoutes()
    })
    chrome.storage.local.set({
      espnConfig: { ...ESPN_CONFIG, leagueId: "999" }
    })
    await tick(0)
    expect(requests("leagues/999")).toHaveLength(1)
  })

  it("delays live games", async () => {
    const { routes, sent } = await bootBackground({
      stored: { ...fantasyOn, delaySeconds: 20 },
      routes: liveRoutes()
    })
    const updated = nbaBoxscoreGame()
    updated.homeTeam.players[0].statistics.points = 40
    routes.boxscore_G1 = { game: updated }
    const latest = () => sent("UPDATE_FANTASY").at(-1).players[0].fpts
    await tick(15000)
    expect(sent("UPDATE_FANTASY")).toEqual([])
    expect(sent("WAITING_FANTASY").length).toBeGreaterThan(0)
    await tick(6000)
    expect(latest()).toBe(25)
    await tick(5000)
    expect(latest()).toBe(40)
  })

  it("delays live games when the sidebar opens, but not the button", async () => {
    const { send, sent } = await bootBackground({
      stored: { ...fantasyOn, delaySeconds: 30 },
      routes: liveRoutes()
    })
    await send({ type: "REFRESH_FANTASY", source: "auto" })
    await tick(25000)
    expect(sent("UPDATE_FANTASY")).toEqual([])
    expect(sent("WAITING_FANTASY").length).toBeGreaterThan(0)
    await send({ type: "REFRESH_FANTASY", source: "manual" })
    expect(sent("UPDATE_FANTASY")).toHaveLength(1)
  })

  it("keeps the delay when the sidebar opens during a sync", async () => {
    const { send, sent } = await bootBackground({
      stored: { ...fantasyOn, delaySeconds: 30 },
      routes: {
        ...liveRoutes(),
        "fantasy.espn.com": () =>
          new Promise((r) => setTimeout(() => r(espnLeague()), 1000))
      }
    })
    await send({ type: "REFRESH_FANTASY", source: "auto" })
    await tick(20000)
    expect(sent("UPDATE_FANTASY")).toEqual([])
  })

  it("holds back the end of the last live game", async () => {
    const startedAt = { gameTimeUTC: "2026-12-28T17:30:00Z" }
    const { routes, sent } = await bootBackground({
      stored: { ...fantasyOn, delaySeconds: 30 },
      routes: {
        ...liveRoutes(),
        todaysScoreboard: scoreboard([nbaGame(startedAt)])
      }
    })
    await tick(60000)
    routes.todaysScoreboard = scoreboard([
      nbaGame({ ...startedAt, gameStatus: 3 })
    ])
    routes.boxscore_G1 = { game: nbaBoxscoreGame({ gameStatus: 3 }) }
    await tick(29000)
    const latest = () => sent("UPDATE_FANTASY").at(-1).players[0].status
    expect(latest()).toBe("live")
    await tick(10000)
    expect(latest()).toBe("final")
  })

  it("skips the delay when no game is live", async () => {
    const { sent } = await bootBackground({
      stored: { ...fantasyOn, delaySeconds: 60 },
      routes: {
        ...liveRoutes(),
        todaysScoreboard: scoreboard([nbaGame({ gameStatus: 3 })]),
        boxscore_G1: { game: nbaBoxscoreGame({ gameStatus: 3 }) }
      }
    })
    expect(sent("UPDATE_FANTASY")).toHaveLength(1)
  })

  it("surfaces an ESPN error when there is no roster yet", async () => {
    const { sent, store } = await bootBackground({
      stored: fantasyOn,
      routes: { ...liveRoutes(), "fantasy.espn.com": json({}, 401) }
    })
    expect(sent("UPDATE_FANTASY")[0]).toMatchObject({
      status: { state: "needs_login" },
      players: []
    })
    expect(store.fantasyStatus.state).toBe("needs_login")
  })

  it("keeps using the cached roster when a refetch fails", async () => {
    const { routes, sent } = await bootBackground({
      stored: fantasyOn,
      routes: liveRoutes()
    })
    routes["fantasy.espn.com"] = json({}, 500)
    await tick(70000)
    expect(sent("UPDATE_FANTASY").at(-1).players).toHaveLength(1)
  })

  it("waits 15 seconds before retrying an unpublished boxscore", async () => {
    const { requests } = await bootBackground({
      stored: fantasyOn,
      routes: { ...liveRoutes(), boxscore_G1: json({}, 403) }
    })
    const cdnRequests = () =>
      requests("boxscore_G1").filter((u) => u.includes("cdn.nba.com"))
    await tick(14000)
    expect(cdnRequests()).toHaveLength(1)
    await tick(2000)
    expect(cdnRequests()).toHaveLength(2)
  })

  it("refreshes on request, throttling automatic ones", async () => {
    const { send, requests } = await bootBackground({
      stored: fantasyOn,
      routes: liveRoutes()
    })
    expect(await send({ type: "REFRESH_FANTASY", source: "auto" })).toEqual({
      ok: true
    })
    expect(requests("espn.com")).toHaveLength(2)
    expect(await send({ type: "REFRESH_FANTASY", source: "auto" })).toEqual({
      ok: true,
      throttled: true
    })
    expect(requests("espn.com")).toHaveLength(2)
    await send({ type: "REFRESH_FANTASY", source: "manual" })
    expect(requests("espn.com")).toHaveLength(3)
  })

  it("queues a refresh that arrives during a sync", async () => {
    const { send, requests } = await bootBackground({
      stored: fantasyOn,
      routes: {
        ...liveRoutes(),
        "fantasy.espn.com": () =>
          new Promise((r) => setTimeout(() => r(espnLeague()), 1000))
      }
    })
    await send({ type: "REFRESH_FANTASY", source: "manual" })
    await send({ type: "REFRESH_FANTASY", source: "manual" })
    expect(requests("espn.com")).toHaveLength(1)
    await tick(3000)
    expect(requests("espn.com")).toHaveLength(2)
  })

  it("refuses a refresh while fantasy is off", async () => {
    const { send } = await bootBackground()
    expect(await send({ type: "REFRESH_FANTASY", source: "manual" })).toEqual({
      ok: false
    })
  })
})

describe("simulation", () => {
  const start = { type: "START_SIMULATION", tabId: 1 }

  it("sends mock data to the tab and pauses real polling", async () => {
    const { send, sent, fetchMock, store } = await bootBackground({
      stored: { ...watching, displayMode: "off" },
      routes: liveRoutes()
    })
    expect(await send({ type: "GET_SIMULATION_STATUS" })).toEqual({
      running: false
    })
    expect(await send(start)).toEqual({ success: true, running: true })
    expect(await send({ type: "GET_SIMULATION_STATUS" })).toEqual({
      running: true
    })
    expect(store.displayMode).toBe("statbug")
    expect(sent("UPDATE_BOXSCORE", 1)[0].homeTeam.tricode).toBe("BOS")

    fetchMock.mockClear()
    await tick(7000)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(sent("UPDATE_BOXSCORE")).toHaveLength(3) // start + one per 3.5s
    expect(sent("UPDATE_FANTASY")).toEqual([])
  })

  it.each(["fantasy", "both"])("feeds the sidebar in %s mode", async (mode) => {
    const { send, sent, store } = await bootBackground({
      stored: { displayMode: mode }
    })
    await send(start)
    expect(store.displayMode).toBe(mode)
    expect(sent("SET_DISPLAY_MODE", 1).at(-1).mode).toBe(mode)
    expect(sent("UPDATE_FANTASY", 1)[0].players).toHaveLength(9)
    expect((await send({ type: "GET_FANTASY" })).snapshot.players).toHaveLength(
      9
    )
  })

  it("hands back to real data when stopped", async () => {
    const { send, sent, chrome } = await bootWatching({
      stored: { ...fantasyOn, displayMode: "both", selectedGameId: "G1" },
      routes: liveRoutes()
    })
    await send(start)
    chrome.tabs.sendMessage.mockClear()
    expect(await send({ type: "STOP_SIMULATION" })).toEqual({
      success: true,
      running: false
    })
    await tick(6000)
    expect(sent("RESET_FANTASY", 1)).toHaveLength(1)
    expect(sent("UPDATE_BOXSCORE").at(-1).homeTeam.tricode).toBe("LAL")
    expect(sent("UPDATE_FANTASY").at(-1).players).toHaveLength(1)
  })

  it("stops when the overlay is turned off", async () => {
    const { send } = await bootBackground()
    await send(start)
    await send({ type: "SET_DISPLAY_MODE", mode: "off", tabId: 1 })
    expect(await send({ type: "GET_SIMULATION_STATUS" })).toEqual({
      running: false
    })
  })
})
