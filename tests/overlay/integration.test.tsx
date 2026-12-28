// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { bootBackground } from "../helpers/background"

// Connects the real service worker to the real overlay
const connect = async (stored: Record<string, any>) => {
  const worker = await bootBackground({ stored })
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
    expect(screen.getByTitle("Nikola Jokić")).toBeTruthy()

    await act(async () => void (await vi.advanceTimersByTimeAsync(3500)))
    expect(bar()!.textContent).toContain("31P") // LeBron's three

    await send({ type: "STOP_SIMULATION" })
    expect(screen.queryByTitle("Nikola Jokić")).toBeNull()
  })

  // KNOWN BUG: only the sidebar is told to reset, so without a selected game
  // the bar stays on the simulator's last frame
  it.fails("clears the bar when stopped with no game selected", async () => {
    const { send } = await connect({ displayMode: "both" })
    await send({ type: "START_SIMULATION", tabId: 1 })
    await send({ type: "STOP_SIMULATION" })
    await act(async () => void (await vi.advanceTimersByTimeAsync(10000)))
    expect(bar()).toBeNull()
  })
})
