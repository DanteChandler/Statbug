import { describe, expect, it } from "vitest"

import {
  mayHaveJustEnded,
  normalizeDelaySeconds,
  pickDelayed
} from "~shared/delay"

const at = (...timestamps: number[]) =>
  timestamps.map((timestamp) => ({ timestamp }))

describe("normalizeDelaySeconds", () => {
  it.each([
    [30, 30],
    [0, 0],
    [120, 120],
    [900, 120],
    [-5, 0],
    [NaN, 0],
    [undefined, 0]
  ])("turns %s into %s", (value, expected) => {
    expect(normalizeDelaySeconds(value)).toBe(expected)
  })
})

describe("mayHaveJustEnded", () => {
  const now = Date.parse("2026-12-29T03:00:00Z")

  it.each([
    ["2026-12-29T00:30:00Z", true],
    ["2026-12-28T22:00:00Z", false],
    ["2026-12-28T00:30:00Z", false],
    ["2026-12-29T03:30:00Z", false],
    // Unknown start: be careful
    ["", true]
  ])("start %s: %s", (startsAt, expected) => {
    expect(mayHaveJustEnded(startsAt, now)).toBe(expected)
  })
})

describe("pickDelayed", () => {
  it("returns null for an empty buffer", () => {
    expect(pickDelayed([], 0, 1000)).toBeNull()
  })

  it("returns the newest entry when there is no delay", () => {
    expect(pickDelayed(at(100, 200, 300), 0, 300)?.timestamp).toBe(300)
  })

  it("picks the newest entry that is at least the delay old", () => {
    expect(pickDelayed(at(100, 200, 300), 150, 400)?.timestamp).toBe(200)
  })

  it("includes an entry exactly as old as the delay", () => {
    expect(pickDelayed(at(100, 200, 300), 100, 300)?.timestamp).toBe(200)
  })

  it("returns null when nothing is old enough yet", () => {
    expect(pickDelayed(at(300, 200, 400), 5000, 1000)).toBeNull()
    expect(pickDelayed(at(100), 100, 199)).toBeNull()
  })

  it("does not depend on buffer order", () => {
    expect(pickDelayed(at(300, 100, 200), 0, 250)?.timestamp).toBe(200)
  })

  it("prefers the later entry when timestamps tie", () => {
    const buffer = [
      { timestamp: 100, id: "first" },
      { timestamp: 100, id: "second" }
    ]
    expect(pickDelayed(buffer, 0, 100)?.id).toBe("second")
  })

  it("does not modify the buffer", () => {
    const buffer = at(300, 100)
    pickDelayed(buffer, 0, 1000)
    expect(buffer).toEqual(at(300, 100))
  })
})
