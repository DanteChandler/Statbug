// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import Popup from "~popup"

import { json, scoreboard } from "../helpers/background"
import { createChromeMock } from "../helpers/chrome"
import { nbaGame } from "../helpers/factories"

let mock: ReturnType<typeof createChromeMock>
const TEAM_URL =
  "https://fantasy.espn.com/basketball/team?leagueId=123&teamId=4&seasonId=2027"

const scheduled = (away: string, home: string) => ({
  away,
  home,
  startsAt: "2026-12-29T00:30:00Z"
})

const mount = async (
  stored: Record<string, any> = {},
  replies: Record<string, any> = {}
) => {
  mock = createChromeMock(stored)
  const allReplies: Record<string, any> = {
    FETCH_SCHEDULE: { success: true, data: scoreboard() },
    FETCH_LEAGUE_SCHEDULE: {
      success: true,
      schedule: {
        "2026-12-28": [scheduled("CHI", "ATL")],
        "2027-01-02": Array(7).fill(scheduled("DEN", "PHX"))
      }
    },
    GET_SIMULATION_STATUS: { running: false },
    GET_DISPLAY_MODE: { mode: stored.displayMode ?? "off" },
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
const openTab = (name: string) => click(screen.getByRole("tab", { name }))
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
            nbaGame({ gameStatusText: "" }),
            nbaGame({
              gameId: "G2",
              gameStatus: 1,
              gameTimeUTC: undefined,
              homeTeam: { teamTricode: "DEN" }
            }),
            nbaGame({
              gameId: "G3",
              gameStatus: 3,
              gameStatusText: "Final",
              homeTeam: { teamTricode: "PHX" }
            })
          ])
        }
      }
    )
    for (const text of ["Lakers", "Live", "Upcoming", "Final"])
      expect(screen.getByText(text)).toBeTruthy()
    await click(screen.getByText("Nuggets"))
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
    expect(screen.getByText("Lakers")).toBeTruthy()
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
    expect(screen.getByText("Lakers")).toBeTruthy()
  })

  it("shows an error when every source fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
    await mount({}, { FETCH_SCHEDULE: undefined })
    expect(screen.getByText(/Failed to reach NBA servers/)).toBeTruthy()
  })
})

describe("spoilers and prompts", () => {
  const live = nbaGame({
    gameStatusText: "Q4 2:31",
    awayTeam: { teamTricode: "LAL", score: 98 },
    homeTeam: { teamTricode: "BOS", score: 101 }
  })
  const replies = {
    FETCH_SCHEDULE: { success: true, data: scoreboard([live]) }
  }

  it("shows the live score and clock without a TV delay", async () => {
    await mount({}, replies)
    for (const text of ["98", "101", "Q4 2:31"])
      expect(screen.getByText(text)).toBeTruthy()
  })

  it("hides the live score and clock with a TV delay", async () => {
    await mount({ delaySeconds: 30 }, replies)
    expect(screen.getByText("Live")).toBeTruthy()
    for (const text of ["98", "101", "Q4 2:31"])
      expect(screen.queryByText(text)).toBeNull()
  })

  it.each([0, 30])(
    "moves the selected game to the scoreboard (delay %i)",
    async (delaySeconds) => {
      await mount({ selectedGameId: "G1", delaySeconds }, replies)
      const scoreboard = within(screen.getByRole("banner"))
      expect(scoreboard.getByText("Celtics")).toBeTruthy()
      expect(!!scoreboard.queryByText("98")).toBe(delaySeconds === 0)
      expect(screen.getByText("No other games today.")).toBeTruthy()
    }
  )

  it("shows a new final score only once the TV delay has passed", async () => {
    const finished = nbaGame({
      gameStatus: 3,
      gameStatusText: "Final",
      gameTimeUTC: "2026-12-28T17:30:00Z",
      awayTeam: { teamTricode: "BOS", score: 98 },
      homeTeam: { teamTricode: "LAL", score: 101 }
    })
    await mount(
      { delaySeconds: 30 },
      { FETCH_SCHEDULE: { success: true, data: scoreboard([finished]) } }
    )
    expect(screen.queryByText("98")).toBeNull()
    expect(screen.queryByText("Final")).toBeNull()
    await act(async () => void vi.advanceTimersByTime(31000))
    expect(screen.getByText("98")).toBeTruthy()
    expect(screen.getByText("Final")).toBeTruthy()
  })

  it("asks for a game when the saved one isn't on today", async () => {
    await mount({ selectedGameId: "OLD" }, replies)
    expect(screen.getByText(/Pick a game to follow/)).toBeTruthy()
    await click(screen.getByText("Celtics"))
    expect(screen.queryByText(/Pick a game to follow/)).toBeNull()
  })

  it("asks for an ESPN team only when the sidebar needs one", async () => {
    await mount({ displayMode: "both" })
    await click(screen.getByText(/Add your ESPN team/))
    expect(screen.getByLabelText("ESPN team URL")).toBeTruthy()
    cleanup()
    await mount({ displayMode: "statbug" })
    expect(screen.queryByText(/Add your ESPN team/)).toBeNull()
  })
})

describe("settings", () => {
  it.each([
    ["Off", "off"],
    ["Statbug", "statbug"],
    ["Fantasy", "fantasy"],
    ["Both", "both"]
  ])("sets display mode %s on the active tab", async (name, mode) => {
    await mount({ displayMode: mode === "off" ? "statbug" : "off" })
    const modes = screen.getByRole("group", { name: "Display mode" })
    await click(within(modes).getByRole("button", { name }))
    expect(mock.store.displayMode).toBe(mode)
    expect(sent("SET_DISPLAY_MODE")).toEqual([
      { type: "SET_DISPLAY_MODE", mode, tabId: 1 }
    ])
  })

  it("shows the mode of the tab it was opened on", async () => {
    const pressed = () =>
      within(screen.getByRole("group", { name: "Display mode" }))
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-pressed") === "true")
        .map((b) => b.textContent)

    await mount({ displayMode: "both" })
    expect(sent("GET_DISPLAY_MODE")).toEqual([
      { type: "GET_DISPLAY_MODE", tabId: 1 }
    ])
    expect(pressed()).toEqual(["Both"])
    cleanup()

    // The overlay is on in another tab: show Off, but leave it running there
    await mount({ displayMode: "both" }, { GET_DISPLAY_MODE: { mode: "off" } })
    expect(pressed()).toEqual(["Off"])
    // Clicking Off again must not turn it off over there either
    const modes = screen.getByRole("group", { name: "Display mode" })
    await click(within(modes).getByRole("button", { name: "Off" }))
    expect(mock.store.displayMode).toBe("both")
    expect(sent("SET_DISPLAY_MODE")).toEqual([])
  })

  const chooseOnTab = async (tab: any, stored: Record<string, any> = {}) => {
    await mount({ displayMode: "off", ...stored })
    mock.chrome.tabs.query.mockResolvedValue([{ id: 1, ...tab }])
    mock.chrome.tabs.sendMessage.mockRejectedValue(new Error("no receiver"))
    const modes = screen.getByRole("group", { name: "Display mode" })
    await click(within(modes).getByRole("button", { name: "Statbug" }))
  }

  it.each([
    [{ url: "https://example.com/", status: "complete" }, /Refresh this page/],
    [{ status: "complete" }, /can't run on this page/],
    [
      { url: "https://chromewebstore.google.com/x", status: "complete" },
      /can't run on this page/
    ]
  ])("says why it can't turn on in %j", async (tab, text) => {
    await chooseOnTab(tab)
    expect(screen.getByRole("status").textContent).toMatch(text)
    // An overlay in another tab stays on
    expect(sent("SET_DISPLAY_MODE")).toEqual([])
    expect(mock.store.displayMode).toBe("off")
  })

  it("turns on in a page that is still loading", async () => {
    await chooseOnTab({ url: "https://example.com/", status: "loading" })
    expect(screen.queryByRole("status")).toBeNull()
    expect(sent("SET_DISPLAY_MODE")).toHaveLength(1)
  })

  it("does not start the simulator where it can't be seen", async () => {
    await chooseOnTab({ status: "complete" }, { devModeUnlocked: true })
    await click(screen.getByRole("button", { name: "Start Simulation" }))
    expect(sent("START_SIMULATION")).toEqual([])
  })

  it("limits the TV delay to 2 minutes", async () => {
    await mount()
    const input = screen.getByLabelText(/TV delay/) as HTMLInputElement
    fireEvent.change(input, { target: { value: "900" } })
    await click(screen.getByRole("button", { name: "Save" }))
    expect(sent("SET_LATENCY")).toEqual([{ type: "SET_LATENCY", seconds: 120 }])
    expect(input.value).toBe("120")
  })

  it("sets the 4th stat", async () => {
    await mount()
    await openTab("Fantasy")
    await click(screen.getByRole("button", { name: "Fantasy points" }))
    expect(mock.store.fourthStatMode).toBe("fpts")
  })

  it("turns streak effects off and on, and remembers it", async () => {
    await mount()
    const button = (name: string) =>
      within(screen.getByRole("group", { name: "Streak effects" })).getByRole(
        "button",
        { name }
      )
    expect(button("On").getAttribute("aria-pressed")).toBe("true")
    await click(button("Off"))
    expect(mock.store.streakEffects).toBe(false)
    cleanup()
    await mount({ streakEffects: false })
    expect(button("Off").getAttribute("aria-pressed")).toBe("true")
    await click(button("On"))
    expect(mock.store.streakEffects).toBe(true)
  })

  it("parses, saves and clears the ESPN URL", async () => {
    await mount()
    await openTab("Fantasy")
    const input = screen.getByPlaceholderText(/ESPN Fantasy team URL/)
    const type = (value: string) =>
      act(async () => void fireEvent.change(input, { target: { value } }))
    await type(TEAM_URL)
    expect(screen.getByText("✓ League 123, team 4, season 2027")).toBeTruthy()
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
    await openTab("Fantasy")
    await act(
      async () =>
        void fireEvent.change(
          screen.getByPlaceholderText(/ESPN Fantasy team URL/),
          { target: { value: TEAM_URL.replace("&seasonId=2027", "") } }
        )
    )
    expect(screen.getByText("✓ League 123, team 4, season 2027")).toBeTruthy()
    expect(mock.store.espnConfig).toEqual({ leagueId: "123", teamId: 4 })
  })

  it("loads saved settings and sends a new TV delay", async () => {
    await mount({ delaySeconds: 12, espnLeagueUrl: TEAM_URL })
    const input = screen.getByRole<HTMLInputElement>("spinbutton")
    expect(input.value).toBe("12")
    fireEvent.change(input, { target: { value: "30" } })
    await click(screen.getByRole("button", { name: "Save" }))
    expect(sent("SET_LATENCY")).toEqual([{ type: "SET_LATENCY", seconds: 30 }])
    expect(screen.getByText("Saved")).toBeTruthy()
    act(() => void vi.advanceTimersByTime(2000))
    expect(screen.getByText("Save")).toBeTruthy()
    await openTab("Fantasy")
    expect(screen.getByDisplayValue(TEAM_URL)).toBeTruthy()
  })
})

describe("simulator controls", () => {
  it("toggles developer mode with 5 header clicks", async () => {
    await mount()
    const header = screen.getByRole("heading", { name: "Statbug" })
    for (let i = 0; i < 4; i++) await click(header)
    expect(screen.queryByText("Developer mode")).toBeNull()
    await click(header)
    expect(screen.getByText("Developer mode")).toBeTruthy()
    expect(mock.store.devModeUnlocked).toBe(true)
    for (let i = 0; i < 5; i++) await click(header)
    expect(screen.queryByText("Developer mode")).toBeNull()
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
    expect(screen.getByText(/Simulator running/)).toBeTruthy()
  })
})

describe("schedule calendar", () => {
  const day = { gameDate: "12/28/2026 00:00:00", games: [{}, {}, {}, {}] }

  it("uses S3 when the worker and the CDN both fail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.includes("cdn.nba.com")
          ? json({}, 403)
          : json({ leagueSchedule: { gameDates: [day] } })
      )
    )
    await mount({}, { FETCH_LEAGUE_SCHEDULE: { success: false } })
    await openTab("Schedule")
    expect(screen.getByText("4 games")).toBeTruthy()
  })

  it("says when the schedule can't be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
    await mount({}, { FETCH_LEAGUE_SCHEDULE: { success: false } })
    await openTab("Schedule")
    expect(screen.getByText(/Couldn't load the schedule/)).toBeTruthy()
  })

  it("lists today's games, then those of the day clicked", async () => {
    await mount(
      {},
      {
        FETCH_LEAGUE_SCHEDULE: {
          success: true,
          schedule: {
            "2026-12-28": [scheduled("CHI", "ATL")],
            "2026-12-29": [scheduled("DEN", "PHX"), scheduled("MIA", "ORL")]
          }
        }
      }
    )
    await openTab("Schedule")
    expect(screen.getByRole("heading", { name: /^Monday/ })).toBeTruthy()
    expect(screen.getByText("Bulls")).toBeTruthy()
    // 12h or 24h, depending on the machine
    expect(screen.getByText(/^(7|19):30/)).toBeTruthy()
    await click(screen.getByRole("button", { name: /^29/ }))
    expect(screen.queryByText("Bulls")).toBeNull()
    for (const team of ["Nuggets", "Suns", "Heat", "Magic"])
      expect(screen.getByText(team)).toBeTruthy()
    await click(screen.getByRole("button", { name: /^30/ }))
    expect(screen.getByText("No games this day.")).toBeTruthy()
  })

  it("ignores an empty cache", async () => {
    await mount({
      leagueSchedule: {},
      leagueScheduleFetchedAt: Date.now()
    })
    expect(sent("FETCH_LEAGUE_SCHEDULE")).toHaveLength(1)
  })

  it("shows game counts and moves between months", async () => {
    await mount()
    await openTab("Schedule")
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
      leagueSchedule: { "2026-12-28": [scheduled("CHI", "ATL")] },
      leagueScheduleFetchedAt: Date.now() - hours * 3600 * 1000
    })
    expect(sent("FETCH_LEAGUE_SCHEDULE")).toHaveLength(fetches)
  })
})
