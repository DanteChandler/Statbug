import { vi } from "vitest"

import { createChromeMock } from "./chrome"
import { nbaBoxscoreGame, nbaGame } from "./factories"

type Reply = unknown | (() => unknown | Promise<unknown>)

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status })

/**
 * Loads a fresh service worker against mocked chrome.* and fetch. `routes`
 * maps a URL fragment to a reply; the first match wins, anything else is 404.
 * Requires fake timers.
 */
export const bootBackground = async ({
  stored = {},
  routes = {}
}: {
  stored?: Record<string, any>
  routes?: Record<string, Reply>
} = {}) => {
  vi.resetModules()
  const mock = createChromeMock(stored)
  const allRoutes: Record<string, Reply> = { ...routes }
  const fetchMock = vi.fn(async (input: string, _init?: RequestInit) => {
    for (const [fragment, reply] of Object.entries(allRoutes)) {
      if (!input.includes(fragment)) continue
      const value = await (typeof reply === "function" ? reply() : reply)
      return value instanceof Response ? value.clone() : json(value)
    }
    return json({}, 404)
  })
  vi.stubGlobal("chrome", mock.chrome)
  vi.stubGlobal("fetch", fetchMock)
  await import("~background")
  await vi.advanceTimersByTimeAsync(0)

  // Dispatches a runtime message and resolves with the worker's response
  const send = async (msg: any, sender: any = {}) => {
    const respond = vi.fn()
    mock.chrome.runtime.onMessage.emit(msg, sender, respond)
    await vi.advanceTimersByTimeAsync(0)
    return respond.mock.calls[0]?.[0]
  }

  const sent = (type: string, tabId?: number) =>
    mock.chrome.tabs.sendMessage.mock.calls
      .filter(
        ([id, m]) => m.type === type && (tabId === undefined || id === tabId)
      )
      .map(([, m]) => m)

  const requests = (fragment: string) =>
    fetchMock.mock.calls.map(([url]) => url).filter((u) => u.includes(fragment))

  return { ...mock, routes: allRoutes, fetchMock, send, sent, requests }
}

export const ESPN_CONFIG = { leagueId: "123", teamId: 4, seasonId: 2027 }

export const espnLeague = (fullName = "LeBron James", proTeamId = 13) => ({
  teams: [
    {
      id: 4,
      roster: {
        entries: [
          {
            lineupSlotId: 0,
            playerPoolEntry: { player: { id: 1966, fullName, proTeamId } }
          }
        ]
      }
    }
  ]
})

export const scoreboard = (games: any[] = [nbaGame()]) => ({
  scoreboard: { gameDate: "2026-12-28", games }
})

// Routes for one live game with a rostered player
export const liveRoutes = (): Record<string, Reply> => ({
  todaysScoreboard: scoreboard(),
  boxscore_G1: { game: nbaBoxscoreGame() },
  playbyplay_G1: { game: { actions: [] } },
  "fantasy.espn.com": espnLeague()
})
