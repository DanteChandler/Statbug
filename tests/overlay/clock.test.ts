import { describe, expect, it } from "vitest"

import { clockToSeconds, formatPlayClock, gameClockLabel } from "~overlay/clock"

describe("formatPlayClock", () => {
  it.each([
    ["PT05M30.00S", 3, "Q3 5:30"],
    ["PT00M04.90S", 4, "Q4 0:04"],
    ["PT01M00.00S", 5, "OT1 1:00"],
    ["", 3, ""],
    ["PT05M30.00S", 0, ""],
    ["5:30", 3, ""]
  ])("%j in period %d -> %j", (clock, period, expected) => {
    expect(formatPlayClock(clock, period)).toBe(expected)
  })
})

describe("clockToSeconds", () => {
  it.each([
    ["PT05M30.50S", 330.5],
    ["PT00M00.00S", 0],
    ["", 0],
    ["5:30", 0]
  ])("%j -> %d", (clock, expected) => {
    expect(clockToSeconds(clock)).toBe(expected)
  })
})

describe("gameClockLabel", () => {
  it.each([
    [1, 0, 720, "Pregame"],
    [2, 3, 252, "Q3 4:12"],
    [2, 5, 9, "OT1 0:09"],
    [2, 1, 0, "End Q1"],
    [2, 2, 0, "Halftime"],
    [2, 4, 0, "End Q4"],
    [2, 6, 0, "End OT2"],
    [3, 4, 0, "Final"],
    [2, 0, 0, ""]
  ])(
    "status %i, period %i, %i seconds is %j",
    (status, period, secs, label) => {
      expect(gameClockLabel(status, period, secs)).toBe(label)
    }
  )
})
