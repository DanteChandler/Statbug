import { describe, expect, it } from "vitest"

import {
  formatMinutes,
  formatPeriodClock,
  parseIsoClockSeconds
} from "~nba/format"

describe("formatMinutes", () => {
  it.each([
    ["PT34M12.00S", "34"],
    ["PT34M", "34"],
    ["PT00M45.00S", "0"],
    ["PT45S", "0"],
    ["PT1H02M", "62"],
    ["pt5m", "5"],
    ["34:12", "34"],
    ["05:07.5", "5"],
    ["34", "34"],
    ["34.9", "34"],
    [" 12 ", "12"],
    [34.9, "34"],
    [0, "0"]
  ])("formats %j as %j", (input, expected) => {
    expect(formatMinutes(input)).toBe(expected)
  })

  it.each([
    [undefined],
    [null],
    [""],
    ["PT"],
    ["abc"],
    [-1],
    [NaN],
    [Infinity],
    [{}]
  ])("returns a dash for unusable input %j", (input) => {
    expect(formatMinutes(input)).toBe("-")
  })

  it("returns a dash with no candidates", () => {
    expect(formatMinutes()).toBe("-")
  })

  it("uses the first usable candidate", () => {
    expect(formatMinutes("", null, "bad", "PT12M", "PT30M")).toBe("12")
  })
})

describe("parseIsoClockSeconds", () => {
  it.each([
    ["PT04M12.00S", 252],
    ["PT00M05.40S", 5.4],
    ["PT12M00S", 720],
    ["PT00M00.00S", 0]
  ])("parses %s", (clock, seconds) => {
    expect(parseIsoClockSeconds(clock)).toBe(seconds)
  })

  it.each([[""], ["4:12"], ["PT4M"], [undefined as unknown as string]])(
    "returns null for %j",
    (clock) => {
      expect(parseIsoClockSeconds(clock)).toBeNull()
    }
  )
})

describe("formatPeriodClock", () => {
  it.each([
    [1, 720, "Q1 12:00"],
    [3, 252.4, "Q3 4:12"],
    [4, 5.9, "Q4 0:05"],
    [5, 45, "OT1 0:45"],
    [6, 300, "OT2 5:00"],
    [4, -3, "Q4 0:00"]
  ])("formats period %d with %d seconds", (period, seconds, expected) => {
    expect(formatPeriodClock(period, seconds)).toBe(expected)
  })
})
