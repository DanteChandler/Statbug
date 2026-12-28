// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import Popup from "~popup"

import { json, scoreboard } from "../helpers/background"
import { createChromeMock } from "../helpers/chrome"
import { nbaGame } from "../helpers/factories"

let mock: ReturnType<typeof createChromeMock>
const TEAM_URL =
  "https://fantasy.espn.com/basketball/team?leagueId=123&teamId=4&seasonId=2027"

const mount = async (
  stored: Record<string, any> = {},
  replies: Record<string, any> = {}
) => {
  mock = createChromeMock(stored)
  const allReplies: Record<string, any> = {
    FETCH_SCHEDULE: { success: true, data: scoreboard() },
    FETCH_LEAGUE_SCHEDULE: {
      success: true,
      counts: { "2026-12-28": 1, "2027-01-02": 7 }
    },
    GET_SIMULATION_STATUS: { running: false },
    ...replies
  }
  mock.chrome.runtime.sendMessage.mockImplementation((msg, cb) => {
    if (cb) void Promise.resolve().then(() => cb(allReplies[msg.type]))
    return Promise.resolve()
  })
  vi.stubGlobal("chrome", mock.chrome)
  await act(async () => void render(<Popup />))
}
const click = (el: Element) => act(async () => void fireEvent.click(el))
const sent = (type: string) =>
  mock.chrome.runtime.sendMessage.mock.calls
    .map(([m]) => m)
    .filter((m) => m.type === type)

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T20:00:00Z") })
  vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.spyOn(console, "error").mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("game list", () => {
  it("lists games and selects one", async () => {
    await mount(
      {},
      {
        FETCH_SCHEDULE: {
          success: true,
          data: scoreboard([
            nbaGame(),
            nbaGame({
              gameId: "G2",
              gameStatus: 1,
              homeTeam: { teamTricode: "DEN" }
            }),
            nbaGame({
              gameId: "G3",
              gameStatus: 3,
              homeTeam: { teamTricode: "PHX" }
            })
          ])
        }
      }
    )
    for (const text of ["LAL", "LIVE", "PRE", "FINAL"])
      expect(screen.getByText(text)).toBeTruthy()
    await click(screen.getByText("DEN"))
    expect(mock.store.selectedGameId).toBe("G2")
    expect(sent("CHANGE_GAME")).toEqual([{ type: "CHANGE_GAME", gameId: "G2" }])
  })

  it("says when there are no games", async () => {
    await mount({}, { FETCH_SCHEDULE: { success: true, data: {} } })
    expect(screen.getByText("No games scheduled today.")).toBeTruthy()
  })

  it("fetches directly when the worker fails, trying S3 last", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("cdn.nba.com") ? json({}, 403) : json(scoreboard())
    )
    vi.stubGlobal("fetch", fetchMock)
    await mount({}, { FETCH_SCHEDULE: { success: false, error: "x" } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(screen.getByText("LAL")).toBeTruthy()
  })

  it("tries S3 when the CDN returns invalid JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("cdn.nba.com")
          ? new Response("<html>")
          : json(scoreboard())
      )
    )
    await mount({}, { FETCH_SCHEDULE: { success: false, error: "x" } })
    expect(screen.getByText("LAL")).toBeTruthy()
  })

  it("shows an error when every source fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
    await mount({}, { FETCH_SCHEDULE: undefined })
    expect(screen.getByText(/Failed to reach NBA servers/)).toBeTruthy()
  })
})

describe("settings", () => {
  it.each([
    ["Off", "off"],
    ["Statbug", "statbug"],
    ["Fantasy", "fantasy"],
    ["Both", "both"]
  ])("sets display mode %s on the active tab", async (name, mode) => {
    await mount()
    await click(screen.getByRole("button", { name }))
    expect(mock.store.displayMode).toBe(mode)
    expect(sent("SET_DISPLAY_MODE")).toEqual([
      { type: "SET_DISPLAY_MODE", mode, tabId: 1 }
    ])
  })

  it("sets the 4th stat", async () => {
    await mount()
    await click(screen.getByRole("button", { name: "FPTS" }))
    expect(mock.store.fourthStatMode).toBe("fpts")
  })

  it("parses, saves and clears the ESPN URL", async () => {
    await mount()
    const input = screen.getByPlaceholderText(/ESPN Fantasy team URL/)
    const type = (value: string) =>
      act(async () => void fireEvent.change(input, { target: { value } }))
    await type(TEAM_URL)
    expect(screen.getByText("✓ League 123 · Team 4 · Season 2027")).toBeTruthy()
    expect(mock.store).toMatchObject({
      espnLeagueUrl: TEAM_URL,
      espnConfig: { leagueId: "123", teamId: 4, seasonId: 2027 }
    })
    await type("https://example.com")
    expect(screen.getByText(/Invalid URL/)).toBeTruthy()
    expect(mock.store.espnConfig).toBeNull()
    await type("")
    expect(screen.queryByText(/Invalid URL/)).toBeNull()
  })

  it("accepts an ESPN URL without a season", async () => {
    await mount()
    await act(
      async () =>
        void fireEvent.change(
          screen.getByPlaceholderText(/ESPN Fantasy team URL/),
          { target: { value: TEAM_URL.replace("&seasonId=2027", "") } }
        )
    )
    expect(screen.getByText("✓ League 123 · Team 4 · Season 2027")).toBeTruthy()
    expect(mock.store.espnConfig).toEqual({ leagueId: "123", teamId: 4 })
  })

  it("loads saved settings and sends a new TV delay", async () => {
    await mount({ delaySeconds: 12, espnLeagueUrl: TEAM_URL })
    const input = screen.getByRole<HTMLInputElement>("spinbutton")
    expect(input.value).toBe("12")
    expect(screen.getByDisplayValue(TEAM_URL)).toBeTruthy()
    fireEvent.change(input, { target: { value: "30" } })
    await click(screen.getByRole("button", { name: "SET" }))
    expect(sent("SET_LATENCY")).toEqual([{ type: "SET_LATENCY", seconds: 30 }])
    expect(screen.getByText("SAVED ✓")).toBeTruthy()
    act(() => void vi.advanceTimersByTime(2000))
    expect(screen.getByText("SET")).toBeTruthy()
  })
})

describe("simulator controls", () => {
  it("toggles developer mode with 5 header clicks", async () => {
    await mount()
    const header = screen.getByRole("heading", { name: "Statbug" })
    for (let i = 0; i < 4; i++) await click(header)
    expect(screen.queryByText("DEV MODE")).toBeNull()
    await click(header)
    expect(screen.getByText("DEV MODE")).toBeTruthy()
    expect(mock.store.devModeUnlocked).toBe(true)
    for (let i = 0; i < 5; i++) await click(header)
    expect(screen.queryByText("DEV MODE")).toBeNull()
  })

  it.each([
    ["off", "statbug"],
    ["both", "both"]
  ])("starting from %s uses %s, then stops", async (displayMode, expected) => {
    await mount({ devModeUnlocked: true, displayMode })
    await click(screen.getByText(/Start Simulation/))
    expect(sent("START_SIMULATION")).toEqual([
      { type: "START_SIMULATION", tabId: 1 }
    ])
    expect(mock.store.displayMode).toBe(expected)
    await click(screen.getByText(/Stop Simulation/))
    expect(sent("STOP_SIMULATION")).toHaveLength(1)
    expect(screen.getByText(/Start Simulation/)).toBeTruthy()
  })

  it("shows a simulation that is already running", async () => {
    await mount(
      { devModeUnlocked: true },
      { GET_SIMULATION_STATUS: { running: true } }
    )
    expect(screen.getByText("● LIVE RUNNING")).toBeTruthy()
  })
})

describe("schedule calendar", () => {
  it("shows game counts and moves between months", async () => {
    await mount()
    expect(screen.getByText("December 2026")).toBeTruthy()
    expect(screen.getByText("1 game")).toBeTruthy()
    await click(screen.getByTitle("Next Month"))
    expect(screen.getByText("January 2027")).toBeTruthy()
    expect(screen.getByText("7 games")).toBeTruthy()
    await click(screen.getByTitle("Previous Month"))
    expect(screen.getByText("December 2026")).toBeTruthy()
  })

  it.each([
    [1, 0],
    [25, 1]
  ])("a cache %d hours old causes %d fetches", async (hours, fetches) => {
    await mount({
      leagueScheduleCounts: { "2026-12-28": 3 },
      leagueScheduleFetchedAt: Date.now() - hours * 3600 * 1000
    })
    expect(sent("FETCH_LEAGUE_SCHEDULE")).toHaveLength(fetches)
  })
})
