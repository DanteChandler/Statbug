// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import FantasySidebar from "~fantasy/FantasySidebar"
import type { FantasyPlayer, FantasyStatus } from "~shared/types"

import { createChromeMock } from "../helpers/chrome"
import { fantasyPlayer } from "../helpers/factories"

let mock: ReturnType<typeof createChromeMock>
let updatedAt = 0

const mount = async (stored: Record<string, any> = {}) => {
  mock = createChromeMock({
    displayMode: "fantasy",
    espnConfig: { leagueId: "1", teamId: 1, seasonId: 2027 },
    ...stored
  })
  vi.stubGlobal("chrome", mock.chrome)
  await act(async () => void render(<FantasySidebar />))
}
const receive = (msg: any) =>
  act(() => void mock.chrome.runtime.onMessage.emit(msg))
const update = (
  players: Partial<FantasyPlayer>[],
  status: FantasyStatus = { state: "ok" },
  extra = {}
) =>
  receive({
    type: "UPDATE_FANTASY",
    status,
    players: players.map((p, i) => fantasyPlayer({ espnId: i + 1, ...p })),
    updatedAt: ++updatedAt,
    ...extra
  })
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
// Card titles read "Name, TEAM"
const names = () =>
  [...document.querySelectorAll("div[title]")].map((el) =>
    el.getAttribute("title")!.replace(/, [A-Z]{3}/, "")
  )
const messages = (type: string) =>
  mock.chrome.runtime.sendMessage.mock.calls
    .map(([m]) => m)
    .filter((m) => m.type === type)

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T20:00:00Z") })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("player cards", () => {
  it("sorts live, upcoming and final games", async () => {
    await mount()
    update([
      { name: "Final Guy", status: "final", statusText: "FINAL", fpts: 80 },
      { name: "Pre Guy", status: "pre", statusText: "7:30 PM" },
      { name: "Low Live", fpts: 5 },
      { name: "High Live", fpts: 30 }
    ])
    expect(names()).toEqual(["High Live", "Low Live", "Pre Guy", "Final Guy"])
  })

  it("shows name, team, FPTS and the slash line", async () => {
    await mount()
    update([
      {
        name: "LeBron James",
        fpts: 41,
        stats: { pts: 20, reb: 8, ast: 7, fouls: 3 }
      }
    ])
    const card = document.querySelector("div[title]")!
    const text = card.textContent
    expect(card.getAttribute("title")).toBe("LeBron James, LAL")
    expect(card.querySelector("img")!.src).toContain("/1610612747/")
    expect(text).toContain("L. James")
    expect(text).toContain("41FPTS")
    expect(text).toContain("20 / 8 / 7")
    expect(text).not.toContain("PF")
  })

  it.each([
    [4, "rgb(255, 221, 0)"],
    [5, "rgb(255, 71, 87)"]
  ])("warns at %d fouls", async (fouls, color) => {
    await mount()
    update([{ stats: { fouls } }])
    expect(screen.getByText(`PF ${fouls}`).style.color).toBe(color)
  })

  it("notes players missing from the boxscore", async () => {
    await mount()
    update([
      { name: "Missing", matched: false },
      { name: "Upcoming", matched: false, status: "pre" }
    ])
    expect(names()).toEqual(["Missing (not found in boxscore)", "Upcoming"])
  })
})

describe("live clock", () => {
  const clock = (clockSeconds: number, statusText: string) => [
    { period: 3, clockSeconds, statusText }
  ]

  it("counts down between updates", async () => {
    await mount()
    update(clock(252, "Q3 4:12"))
    wait(3000)
    expect(screen.getByText("Q3 4:09")).toBeTruthy()
  })

  it("stops when a new update shows the same clock", async () => {
    await mount()
    update(clock(252, "Q3 4:12"))
    wait(3000)
    update(clock(252, "Q3 4:12"))
    wait(3000)
    expect(screen.getByText("Q3 4:12")).toBeTruthy()
  })

  it("keeps running through re-sends of one snapshot", async () => {
    await mount()
    update(clock(252, "Q3 4:12"), undefined, { updatedAt: 999 })
    wait(2000)
    update(clock(252, "Q3 4:12"), undefined, { updatedAt: 999 })
    wait(1000)
    expect(screen.getByText("Q3 4:09")).toBeTruthy()
  })
})

describe("status messages", () => {
  it("asks for an ESPN team", async () => {
    await mount({ espnConfig: null })
    expect(screen.getByText("No ESPN team")).toBeTruthy()
  })

  it("says when it is waiting for the TV delay", async () => {
    await mount()
    receive({ type: "WAITING_FANTASY", delayMs: 20000 })
    expect(screen.getByText("Waiting for your TV delay")).toBeTruthy()
    expect(screen.getByText("Stats start after 20 seconds.")).toBeTruthy()
    update([{ name: "LeBron James" }])
    expect(names()).toEqual(["LeBron James"])
    expect(screen.queryByText("Waiting for your TV delay")).toBeNull()
  })

  it("shows loading until data arrives", async () => {
    await mount()
    expect(screen.getByText("Loading roster…")).toBeTruthy()
  })

  it.each([
    ["needs_login", "ESPN sign-in needed"],
    ["bad_config", "Check ESPN URL"],
    ["error", "ESPN unavailable"],
    ["ok", "No games today"]
  ] as const)("shows a message for %s", async (state, title) => {
    await mount()
    update([], { state })
    expect(screen.getByText(title)).toBeTruthy()
  })

  it("keeps the last good list when a refresh fails", async () => {
    await mount()
    update([{ name: "Kept" }])
    update([], { state: "error" })
    expect(names()).toEqual(["Kept"])
    expect(screen.queryByText("ESPN unavailable")).toBeNull()
  })

  it("shows the slate date, highlighted when it is not today's", async () => {
    await mount()
    update([{}], undefined, { scoreboardDate: "2026-12-28" })
    const color = () => screen.getByText(/Dec 2\d/).style.color
    const current = color()
    update([{}], undefined, { scoreboardDate: "2026-12-27" })
    expect(color()).not.toBe(current)
  })

  it("clears the simulator's cards on reset", async () => {
    await mount()
    update([{ name: "Mock" }])
    receive({ type: "RESET_FANTASY" })
    expect(names()).toEqual([])
    expect(screen.getByText("Loading roster…")).toBeTruthy()
  })
})

describe("controls", () => {
  it("collapses and remembers it", async () => {
    await mount()
    fireEvent.click(screen.getByTitle("Hide fantasy sidebar"))
    expect(mock.store.fantasySidebarCollapsed).toBe(true)
    expect(screen.getByTitle("Show fantasy sidebar")).toBeTruthy()
    cleanup()
    await mount({ fantasySidebarCollapsed: true })
    expect(screen.getByTitle("Show fantasy sidebar")).toBeTruthy()
  })

  it("asks for a refresh on mount and from the button", async () => {
    await mount()
    expect(messages("GET_FANTASY").length).toBeGreaterThan(0)
    fireEvent.click(screen.getByText("↻"))
    expect(messages("REFRESH_FANTASY").map((m) => m.source)).toEqual([
      "auto",
      "manual"
    ])
  })

  it("asks for nothing while hidden", async () => {
    await mount({ displayMode: "statbug" })
    expect(messages("REFRESH_FANTASY")).toEqual([])
  })
})
