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

import StatbugOverlay, { getRootContainer } from "~content"

import { createChromeMock } from "./helpers/chrome"
import { boxscoreMessage } from "./helpers/factories"

let mock: ReturnType<typeof createChromeMock>

const mount = async (stored: Record<string, any> = {}, width = 1920) => {
  window.innerWidth = width
  mock = createChromeMock(stored)
  vi.stubGlobal("chrome", mock.chrome)
  await act(async () => void render(<StatbugOverlay />))
}
const receive = (msg: any) =>
  act(() => void mock.chrome.runtime.onMessage.emit(msg))
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const store = (values: Record<string, any>) =>
  act(async () => mock.chrome.storage.local.set(values))

const bar = () => document.getElementById("statbug-topbar")
const headshot = (id: number) =>
  document.querySelector(`#statbug-topbar img[src$="/${id}.png"]`)
// The clickable card for one player
const card = (name = "L. James") =>
  screen.getByText(name).closest<HTMLElement>("[style*='cursor: pointer']")!
const nameColor = (name = "L. James") => screen.getByText(name).style.color
const GOLD = "rgb(255, 221, 0)"
const RED = "rgb(255, 71, 87)"

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T20:00:00Z") })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("visibility", () => {
  it("shows nothing until data arrives", async () => {
    await mount()
    expect(bar()).toBeNull()
    receive(boxscoreMessage())
    expect(bar()).not.toBeNull()
  })

  it.each([
    ["off", false, false],
    ["statbug", true, false],
    ["fantasy", false, true],
    ["both", true, true]
  ])("mode %s: bar %s, sidebar %s", async (displayMode, hasBar, hasSidebar) => {
    await mount({ displayMode })
    receive(boxscoreMessage())
    expect(bar() !== null).toBe(hasBar)
    expect(screen.queryByText("Fantasy") !== null).toBe(hasSidebar)
  })

  it("follows mode changes from the worker", async () => {
    await mount({ displayMode: "statbug" })
    receive(boxscoreMessage())
    receive({ type: "SET_DISPLAY_MODE", mode: "off" })
    expect(bar()).toBeNull()
    receive({ type: "SET_DISPLAY_MODE", mode: "both" })
    expect(bar()).not.toBeNull()
    expect(screen.getByText("Fantasy")).toBeTruthy()
  })

  it("repairs an invalid stored mode", async () => {
    await mount({ displayMode: "legacy" })
    expect(mock.store.displayMode).toBe("statbug")
  })
})

describe("TV delay", () => {
  const NOTICE = "Waiting for your TV delay"
  const waiting = { type: "WAITING_BOXSCORE", delayMs: 30000 }

  it("says it is waiting, then shows the first data", async () => {
    await mount()
    receive(waiting)
    expect(bar()!.textContent).toBe(`${NOTICE}Stats start after 30 seconds`)
    receive(boxscoreMessage())
    expect(screen.queryByText(NOTICE)).toBeNull()
    expect(bar()!.textContent).toContain("L. James")
  })

  it("only says so while the bar is on", async () => {
    await mount({ displayMode: "fantasy" })
    receive(waiting)
    expect(screen.queryByText(NOTICE)).toBeNull()
  })

  it("hides data that is ahead of a new, longer delay", async () => {
    await mount()
    receive({ ...boxscoreMessage(), fetchedAt: Date.now() - 5000 })
    receive(waiting)
    expect(screen.queryByText("L. James")).toBeNull()
    expect(screen.getByText(NOTICE)).toBeTruthy()
  })

  it("keeps data that is already old enough after a worker restart", async () => {
    await mount()
    receive({ ...boxscoreMessage(), fetchedAt: Date.now() - 30000 })
    receive(waiting)
    expect(screen.getByText("L. James")).toBeTruthy()
    expect(screen.queryByText(NOTICE)).toBeNull()
  })

  it("stops waiting on reset", async () => {
    await mount()
    receive(waiting)
    receive({ type: "RESET_BOXSCORE" })
    expect(bar()).toBeNull()
  })
})

describe("top bar content", () => {
  it("shows players, teams and the latest play", async () => {
    await mount()
    receive(boxscoreMessage())
    expect(screen.getByText("L. James")).toBeTruthy()
    expect(screen.getByText("J. Tatum")).toBeTruthy()
    expect(screen.getByText("LAL")).toBeTruthy()
    expect(screen.getByText("BOS")).toBeTruthy()
    expect(screen.getByText("James makes layup")).toBeTruthy()
    expect(screen.getByText("Q3 5:10")).toBeTruthy()
    expect(screen.getByText("#23")).toBeTruthy()
    expect(headshot(2544)).not.toBeNull()
  })

  it.each([
    [1920, "20PTS5REB6AST2PF"],
    [1400, "20P5R6A2PF"],
    [1299, "20P5R6A2PF"]
  ])("lays out stats at %dpx", async (width, text) => {
    await mount({}, width)
    receive(boxscoreMessage())
    expect(card().textContent).toContain(text)
  })

  it("switches to the compact layout when the window narrows", async () => {
    await mount({}, 1920)
    receive(boxscoreMessage())
    const wide = bar()!.innerHTML
    act(() => {
      window.innerWidth = 800
      window.dispatchEvent(new Event("resize"))
    })
    expect(bar()!.innerHTML).not.toBe(wide)
    expect(card().textContent).toContain("20P5R6A2PF")
  })

  it("shows FPTS in the 4th slot, shortened when space is tight", async () => {
    // 20 + 1 - 15 + 16 - 4 + 3 + 5 + 12 + 4 + 0 - 4
    await mount({ fourthStatMode: "fpts" })
    receive(boxscoreMessage())
    expect(card().textContent).toContain("38FPTS")
    cleanup()
    await mount({ fourthStatMode: "fpts" }, 800)
    receive(boxscoreMessage())
    expect(card().textContent).toContain("38FP")
    expect(card().textContent).not.toContain("FPTS")
  })

  it("opens a player's details and closes them on an outside click", async () => {
    await mount()
    receive(boxscoreMessage())
    fireEvent.click(card())
    expect(screen.getByText("MIN").parentElement!.textContent).toBe("MIN30")
    expect(screen.getByText("FPTS").parentElement!.textContent).toBe("FPTS38")
    expect(screen.getByText("+/-").parentElement!.textContent).toBe("+/-+7")
    fireEvent.mouseDown(document.body)
    expect(screen.queryByText("MIN")).toBeNull()
  })

  it("toggles a player's details on repeated clicks", async () => {
    await mount({ fourthStatMode: "fpts" }, 800)
    receive(boxscoreMessage())
    fireEvent.click(card())
    // FPTS is already in the 4th slot, so the details leave it out
    expect(screen.queryByText("FPTS")).toBeNull()
    expect(screen.getByText("OREB")).toBeTruthy()
    fireEvent.click(card())
    expect(screen.queryByText("OREB")).toBeNull()
  })

  it.each([1920, 1000])(
    "shows player details or team stats, never both, at %d px",
    async (width) => {
      await mount({}, width)
      receive(boxscoreMessage())
      const open = () => ({
        player: screen.queryByText("MIN") !== null,
        teams: screen.queryAllByText("BENCH").length
      })
      fireEvent.click(card())
      expect(open()).toEqual({ player: true, teams: 0 })
      fireEvent.click(screen.getByText("LAL"))
      expect(open()).toEqual({ player: false, teams: 1 })
      fireEvent.click(screen.getByText("BOS"))
      expect(open()).toEqual({ player: false, teams: 2 })
      fireEvent.click(card())
      expect(open()).toEqual({ player: true, teams: 0 })
      fireEvent.click(card("J. Tatum"))
      expect(open()).toEqual({ player: true, teams: 0 })
    }
  )

  it("opens both teams' stats independently", async () => {
    await mount()
    receive(boxscoreMessage())
    fireEvent.click(screen.getByText("LAL"))
    expect(screen.getAllByText("BENCH")).toHaveLength(1)
    fireEvent.click(screen.getByText("BOS"))
    expect(screen.getAllByText("BENCH")).toHaveLength(2)
    fireEvent.click(screen.getByText("LAL"))
    expect(screen.getAllByText("BENCH")).toHaveLength(1)
  })
})

describe("stat events", () => {
  const start = async (fourthStatMode: string, first = {}) => {
    await mount({ fourthStatMode })
    receive(boxscoreMessage(first))
  }

  it.each([
    ["blk", "1BLK"],
    ["stl", "2STL"],
    ["tov", "3TOV"]
  ])("shows %s in the 4th slot for 10 seconds", async (stat, text) => {
    await start("fouls")
    const before = { blk: 0, stl: 1, tov: 2 }[stat]!
    receive(boxscoreMessage({ [stat]: before + 1 }))
    expect(card().textContent).toContain(text)
    wait(9999)
    expect(card().textContent).toContain(text)
    wait(1)
    expect(card().textContent).toContain("2PF")
  })

  it("restarts the 10 seconds on a second event", async () => {
    await start("fouls")
    receive(boxscoreMessage({ blk: 1 }))
    wait(6000)
    receive(boxscoreMessage({ blk: 1, stl: 2 }))
    wait(6000)
    expect(card().textContent).toContain("2STL")
    wait(4000)
    expect(card().textContent).toContain("2PF")
  })

  it("flashes every foul in FPTS mode, then returns to FPTS", async () => {
    await start("fpts")
    receive(boxscoreMessage({ fouls: 3 }))
    expect(card().textContent).toContain("3PF")
    wait(10000)
    expect(card().textContent).toContain("38FPTS")
  })

  it.each([
    [4, GOLD],
    [5, RED]
  ])("colors foul %d in fouls mode", async (fouls, color) => {
    // 9 rebounds keeps the foul count the only matching number on the card
    await start("fouls", { fouls: fouls - 1, reb: 9 })
    receive(boxscoreMessage({ fouls, reb: 9 }))
    expect(within(card()).getByText(String(fouls)).style.color).toBe(color)
  })

  it("drops active flashes when the 4th slot mode changes", async () => {
    await start("fouls")
    receive(boxscoreMessage({ blk: 1 }))
    await store({ fourthStatMode: "fpts" })
    expect(card().textContent).toContain("FPTS")
    expect(card().textContent).not.toContain("BLK")
  })

  it("highlights a scorer for 2 seconds", async () => {
    await start("fouls")
    receive(boxscoreMessage({ pts: 22 }))
    expect(nameColor()).toBe(GOLD)
    expect(nameColor("J. Tatum")).toBe("white")
    wait(2000)
    expect(nameColor()).toBe("white")
  })

  it.each([
    ["reb", 7, "rgb(180, 92, 255)"],
    ["ast", 9, "rgb(0, 204, 255)"]
  ])("flashes %s for 1.5 seconds", async (stat, value, color) => {
    await start("fouls")
    receive(boxscoreMessage({ [stat]: value }))
    const shown = () => within(card()).getByText(String(value)).style.color
    expect(shown()).toBe(color)
    wait(1500)
    expect(shown()).not.toBe(color)
  })

  it("gives a second basket its full highlight", async () => {
    await start("fouls")
    receive(boxscoreMessage({ pts: 22 }))
    wait(1500)
    receive(boxscoreMessage({ pts: 24 }))
    wait(1999)
    expect(nameColor()).toBe(GOLD)
    wait(1)
    expect(nameColor()).toBe("white")
  })

  it.each([
    ["reb", 7, "rgb(180, 92, 255)"],
    ["ast", 9, "rgb(0, 204, 255)"]
  ])("gives a second %s its full flash", async (stat, value, color) => {
    await start("fouls")
    receive(boxscoreMessage({ [stat]: value }))
    wait(1000)
    receive(boxscoreMessage({ [stat]: value + 1 }))
    const shown = () => within(card()).getByText(String(value + 1)).style.color
    wait(1499)
    expect(shown()).toBe(color)
    wait(1)
    expect(shown()).not.toBe(color)
  })

  it("does not flash a player who just came on court", async () => {
    await start("fouls", { id: 1, name: "B. Player", pts: 0 })
    receive(boxscoreMessage())
    expect(nameColor()).toBe("white")
  })

  it("clears the bar and any flashes on reset", async () => {
    await start("fouls")
    receive(boxscoreMessage({ blk: 1, pts: 22 }))
    receive({ type: "RESET_BOXSCORE" })
    expect(bar()).toBeNull()
    receive(boxscoreMessage({ blk: 1, pts: 22 }))
    expect(card().textContent).toContain("2PF")
    expect(nameColor()).toBe("white")
  })

  it("ignores repeated copies of a snapshot", async () => {
    await mount()
    receive(boxscoreMessage({}, { fetchedAt: 1 }))
    receive(boxscoreMessage({ pts: 50 }, { fetchedAt: 1 }))
    expect(card().textContent).toContain("20PTS")
    receive(boxscoreMessage({ pts: 50 }, { fetchedAt: 2 }))
    expect(card().textContent).toContain("50PTS")
  })
})

describe("keepalive", () => {
  const port = (i = 0) => mock.chrome.runtime.connect.mock.results[i].value

  it("pings the worker every 20 seconds while the overlay is on", async () => {
    await mount({ displayMode: "statbug" })
    expect(mock.chrome.runtime.connect).toHaveBeenCalledWith({
      name: "statbug-keepalive"
    })
    wait(40000)
    expect(port().postMessage).toHaveBeenCalledTimes(2)
    receive({ type: "SET_DISPLAY_MODE", mode: "off" })
    expect(port().disconnect).toHaveBeenCalled()
  })

  it("does not connect while the overlay is off", async () => {
    await mount({ displayMode: "off" })
    expect(mock.chrome.runtime.connect).not.toHaveBeenCalled()
  })

  it("does not connect from a tab without the overlay", async () => {
    await mount({ displayMode: "off" })
    // Turned on somewhere else
    await store({ displayMode: "both" })
    expect(mock.chrome.runtime.connect).not.toHaveBeenCalled()
  })

  it("connects when data arrives, even if it missed being turned on", async () => {
    await mount({ displayMode: "off" })
    receive(boxscoreMessage())
    expect(mock.chrome.runtime.connect).toHaveBeenCalledTimes(1)
    receive(boxscoreMessage())
    expect(mock.chrome.runtime.connect).toHaveBeenCalledTimes(1)
  })

  it("reconnects when the worker restarts", async () => {
    await mount({ displayMode: "statbug" })
    act(() => void port().onDisconnect.emit())
    wait(1000)
    expect(mock.chrome.runtime.connect).toHaveBeenCalledTimes(2)
  })
})

describe("getRootContainer", () => {
  it("moves into the fullscreen element and back", async () => {
    const root = (await getRootContainer({} as any)) as HTMLElement
    expect(root.id).toBe("statbug-permanent-root")
    expect(root.parentElement).toBe(document.body)

    const video = document.body.appendChild(document.createElement("div"))
    const setFullscreen = (el: Element | null) => {
      Object.defineProperty(document, "fullscreenElement", {
        value: el,
        configurable: true
      })
      document.dispatchEvent(new Event("fullscreenchange"))
    }
    setFullscreen(video)
    expect(root.parentElement).toBe(video)
    setFullscreen(null)
    expect(root.parentElement).toBe(document.body)
    root.remove()
    video.remove()
  })
})
