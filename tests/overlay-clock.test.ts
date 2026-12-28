import { describe, expect, it } from "vitest"

import { clockToSeconds, formatPlayClock } from "~overlay-clock"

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
