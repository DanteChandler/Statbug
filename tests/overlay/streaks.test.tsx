// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { NO_STREAKS } from "~nba/streaks"
import type { StreakEffect } from "~nba/streaks"
import { StatbugBar } from "~overlay/StatbugBar"

import { createChromeMock } from "../helpers/chrome"
import { boxscoreMessage } from "../helpers/factories"

let mock: ReturnType<typeof createChromeMock>

const mount = async (stored: Record<string, any> = {}, width = 1920) => {
  window.innerWidth = width
  mock = createChromeMock(stored)
  vi.stubGlobal("chrome", mock.chrome)
  await act(async () => void render(<StatbugBar />))
}
const send = (streaks: any, extra: Record<string, any> = {}) =>
  act(
    () =>
      void mock.chrome.runtime.onMessage.emit({
        ...boxscoreMessage(),
        fetchedAt: undefined,
        streaks: { ...NO_STREAKS, ...streaks },
        ...extra
      })
  )
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const layers = () =>
  [...document.querySelectorAll<HTMLElement>("[data-streak]")].map(
    (el) => el.dataset.streak
  )

const run = (points: number): StreakEffect => ({
  kind: "hot",
  level: Math.floor(points / 5) - 1,
  label: `${points}-0 run`,
  shortLabel: `${points}-0 run`
})
const cold: StreakEffect = {
  kind: "cold",
  level: 2,
  label: "7 straight misses, no points in 3 min",
  shortLabel: "7 straight misses"
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T20:00:00Z") })
  // jsdom cannot draw
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("streak labels", () => {
  it("shows for 4 seconds, while the fire carries on", async () => {
    await mount()
    send({})
    send({ away: run(10) })
    expect(screen.getByText("10-0 run").style.opacity).toBe("1")
    wait(3999)
    expect(screen.getByText("10-0 run").style.opacity).toBe("1")
    wait(1)
    expect(screen.getByText("10-0 run").style.opacity).toBe("0")
    wait(400)
    expect(screen.queryByText("10-0 run")).toBeNull()
    expect(layers()).toEqual(["hot"])
  })

  it("comes back only at the next milestone", async () => {
    await mount()
    send({})
    send({ away: run(10) })
    wait(5000)
    send({ away: run(12) })
    expect(screen.queryByText("12-0 run")).toBeNull()
    send({ away: run(15) })
    expect(screen.getByText("15-0 run")).toBeTruthy()
  })

  it("updates while it is showing", async () => {
    await mount()
    send({})
    send({ away: run(10) })
    wait(1000)
    send({ away: run(12) })
    expect(screen.getByText("12-0 run")).toBeTruthy()
    wait(3400)
    expect(screen.queryByText("12-0 run")).toBeNull()
  })

  it("is not shown for a streak already going when the game opens", async () => {
    await mount()
    send({ away: run(20) })
    expect(layers()).toEqual(["hot"])
    expect(screen.queryByText("20-0 run")).toBeNull()
  })

  it("is not shown when switching to a game with a streak", async () => {
    await mount()
    send({})
    const { awayTeam } = boxscoreMessage()
    send({ away: run(20) }, { awayTeam: { ...awayTeam, tricode: "NYK" } })
    expect(screen.queryByText("20-0 run")).toBeNull()
  })

  it("is shorter in the compact bar", async () => {
    await mount({}, 1000)
    send({})
    send({ home: cold })
    expect(screen.getByText(cold.shortLabel)).toBeTruthy()
    expect(screen.queryByText(cold.label)).toBeNull()
  })
})

describe("streak effects", () => {
  it.each([1920, 1000])("marks a hot player at %d px", async (width) => {
    await mount({}, width)
    const id = boxscoreMessage().awayTeam.onCourt[0].id
    send({})
    send({
      players: { [id]: { ...run(10), label: "3 made", shortLabel: "3 made" } }
    })
    expect(layers()).toEqual(["hot"])
    expect(screen.getByText("3 made")).toBeTruthy()
  })

  it("fades out when the streak ends", async () => {
    await mount()
    send({ away: run(10) })
    send({})
    expect(layers()).toEqual(["hot"])
    wait(1500)
    expect(layers()).toEqual([])
  })

  it("switches from fire to frost", async () => {
    await mount()
    send({ away: run(10) })
    send({ away: cold })
    expect(layers()).toEqual(["cold"])
  })

  it("can be turned off and on while a game is on", async () => {
    await mount({ streakEffects: false })
    send({})
    send({ away: run(10) })
    expect(layers()).toEqual([])
    expect(screen.queryByText("10-0 run")).toBeNull()
    await act(async () =>
      mock.chrome.storage.local.set({ streakEffects: true })
    )
    expect(layers()).toEqual(["hot"])
    await act(async () =>
      mock.chrome.storage.local.set({ streakEffects: false })
    )
    wait(1500)
    expect(layers()).toEqual([])
  })

  it("clears when the simulator stops", async () => {
    await mount()
    send({})
    send({ away: run(10) })
    act(
      () => void mock.chrome.runtime.onMessage.emit({ type: "RESET_BOXSCORE" })
    )
    send({ away: run(10) })
    expect(screen.queryByText("10-0 run")).toBeNull()
  })

  it("works with data that has no streaks", async () => {
    await mount()
    send({}, { streaks: undefined })
    send({}, { streaks: undefined })
    expect(document.getElementById("statbug-topbar")).not.toBeNull()
  })

  it("stops drawing when nothing is showing", async () => {
    const cancel = vi.spyOn(globalThis, "cancelAnimationFrame")
    await mount()
    send({ away: run(10) })
    expect(cancel).not.toHaveBeenCalled()
    send({})
    wait(1500)
    expect(cancel).toHaveBeenCalled()
  })
})
