// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { bootBackground, liveRoutes } from "../helpers/background"

// Connects the real service worker to the real overlay
const connect = async (
  stored: Record<string, any>,
  routes: Record<string, any> = {}
) => {
  const worker = await bootBackground({ stored, routes })
  const { runtime, tabs } = worker.chrome
  const workerListeners = runtime.onMessage.listeners()

  tabs.sendMessage.mockImplementation(async (tabId: number, msg: any) => {
    if (tabId !== 1) return
    runtime.onMessage
      .listeners()
      .filter((fn) => !workerListeners.includes(fn))
      .forEach((fn) => fn(msg))
  })
  runtime.sendMessage.mockImplementation((msg: any, cb?: any) =>
    workerListeners.forEach((fn) =>
      fn(msg, { tab: { id: 1 } }, cb ?? (() => {}))
    )
  )
  const { default: Overlay } = await import("~content")
  await act(async () => void render(<Overlay />))
  return {
    ...worker,
    send: (msg: any) => act(async () => void (await worker.send(msg)))
  }
}

const bar = () => document.getElementById("statbug-topbar")

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T20:00:00Z") })
})

afterEach(() => {
  cleanup()
  vi.clearAllTimers()
  vi.useRealTimers()
})

describe("simulator in the overlay", () => {
  it("fills the bar and sidebar, then clears the sidebar", async () => {
    const { send } = await connect({ displayMode: "both" })
    await send({ type: "START_SIMULATION", tabId: 1 })
    expect(bar()!.textContent).toContain("K. Porzingis")
    expect(screen.getByTitle("Nikola Jokić, DEN")).toBeTruthy()

    await act(async () => void (await vi.advanceTimersByTimeAsync(3500)))
    expect(bar()!.textContent).toContain("31P") // LeBron's three

    await send({ type: "STOP_SIMULATION" })
    expect(screen.queryByTitle("Nikola Jokić")).toBeNull()
  })

  it("stays off on a new page while the overlay is on in another tab", async () => {
    const { send } = await connect({
      displayMode: "both",
      overlayTargetTabId: 2
    })
    expect(screen.queryByText("Fantasy")).toBeNull()
    expect(bar()).toBeNull()
    await send({ type: "SET_DISPLAY_MODE", mode: "fantasy", tabId: 1 })
    expect(screen.getByText("Fantasy")).toBeTruthy()
  })

  it("comes back when the overlay's own tab is refreshed", async () => {
    await connect({ displayMode: "fantasy", overlayTargetTabId: 1 })
    expect(screen.getByText("Fantasy")).toBeTruthy()
  })

  it("clears the bar when stopped with no game selected", async () => {
    const { send } = await connect({ displayMode: "both" })
    await send({ type: "START_SIMULATION", tabId: 1 })
    await send({ type: "STOP_SIMULATION" })
    await act(async () => void (await vi.advanceTimersByTimeAsync(10000)))
    expect(bar()).toBeNull()
  })

  it("returns to the selected game when stopped", async () => {
    const { send } = await connect(
      { displayMode: "both", selectedGameId: "G1", overlayTargetTabId: 1 },
      liveRoutes()
    )
    const wait = (ms: number) =>
      act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
    await wait(6000)
    expect(bar()!.textContent).toContain("L. James")
    await send({ type: "START_SIMULATION", tabId: 1 })
    expect(bar()!.textContent).toContain("K. Porzingis")
    await send({ type: "STOP_SIMULATION" })
    await wait(1000)
    expect(bar()!.textContent).toContain("L. James")
    expect(bar()!.textContent).not.toContain("K. Porzingis")
  })
})
