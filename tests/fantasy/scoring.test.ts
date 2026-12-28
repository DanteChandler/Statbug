import { describe, expect, it } from "vitest"

import {
  abbreviateName,
  calculateEspnFantasyPoints,
  isClutchTime,
  sortFantasyPlayers
} from "~fantasy/scoring"

import { fantasyPlayer } from "../helpers/factories"

describe("calculateEspnFantasyPoints", () => {
  it.each([
    ["pts", 1],
    ["tpm", 1],
    ["fga", -1],
    ["fgm", 2],
    ["fta", -1],
    ["ftm", 1],
    ["reb", 1],
    ["ast", 2],
    ["stl", 4],
    ["blk", 4],
    ["tov", -2]
  ])("weights one %s as %d", (stat, weight) => {
    expect(calculateEspnFantasyPoints({ [stat]: 1 })).toBe(weight)
  })

  it("scores a full stat line", () => {
    // 28 + 2 - 19 + 20 - 7 + 6 + 8 + 14 + 4 + 4 - 6
    expect(
      calculateEspnFantasyPoints({
        pts: 28,
        tpm: 2,
        fga: 19,
        fgm: 10,
        fta: 7,
        ftm: 6,
        reb: 8,
        ast: 7,
        stl: 1,
        blk: 1,
        tov: 3
      })
    ).toBe(54)
  })

  it("can be negative", () => {
    expect(calculateEspnFantasyPoints({ fga: 5, tov: 2 })).toBe(-9)
  })

  it("accepts the alias keys", () => {
    expect(calculateEspnFantasyPoints({ fg3m: 3 })).toBe(3)
    expect(calculateEspnFantasyPoints({ to: 1 })).toBe(-2)
    expect(calculateEspnFantasyPoints({ turnovers: 1 })).toBe(-2)
  })

  it("does not count a stat twice when an alias is also present", () => {
    expect(calculateEspnFantasyPoints({ tpm: 2, fg3m: 2 })).toBe(2)
    expect(calculateEspnFantasyPoints({ tov: 1, turnovers: 1 })).toBe(-2)
  })

  it("treats missing or invalid values as zero", () => {
    expect(calculateEspnFantasyPoints(null)).toBe(0)
    expect(calculateEspnFantasyPoints(undefined)).toBe(0)
    expect(calculateEspnFantasyPoints({})).toBe(0)
    expect(calculateEspnFantasyPoints({ pts: NaN, reb: 4 })).toBe(4)
  })
})

describe("sortFantasyPlayers", () => {
  const order = (players: ReturnType<typeof fantasyPlayer>[]) =>
    sortFantasyPlayers(players).map((p) => p.name)

  it("puts live games first, then upcoming, then final", () => {
    expect(
      order([
        fantasyPlayer({ name: "Final", status: "final", fpts: 90 }),
        fantasyPlayer({ name: "Pre", status: "pre" }),
        fantasyPlayer({ name: "Live", status: "live", fpts: -5 })
      ])
    ).toEqual(["Live", "Pre", "Final"])
  })

  it.each(["live", "final"] as const)(
    "sorts %s games by FPTS, highest first",
    (status) => {
      expect(
        order([
          fantasyPlayer({ name: "Low", status, fpts: 10 }),
          fantasyPlayer({ name: "High", status, fpts: 40 }),
          fantasyPlayer({ name: "Mid", status, fpts: 25 })
        ])
      ).toEqual(["High", "Mid", "Low"])
    }
  )

  it("sorts upcoming games by tip-off, ignoring FPTS", () => {
    expect(
      order([
        fantasyPlayer({
          name: "Late",
          status: "pre",
          tipoffUtc: "2026-12-29T03:00:00Z",
          fpts: 50
        }),
        fantasyPlayer({
          name: "Early",
          status: "pre",
          tipoffUtc: "2026-12-29T00:00:00Z"
        })
      ])
    ).toEqual(["Early", "Late"])
  })

  it("breaks ties by name", () => {
    expect(
      order([
        fantasyPlayer({ name: "Bob", fpts: 10 }),
        fantasyPlayer({ name: "Al", fpts: 10 })
      ])
    ).toEqual(["Al", "Bob"])
  })

  it("does not modify its input", () => {
    const players = [
      fantasyPlayer({ name: "Low", fpts: 1 }),
      fantasyPlayer({ name: "High", fpts: 2 })
    ]
    sortFantasyPlayers(players)
    expect(players.map((p) => p.name)).toEqual(["Low", "High"])
  })
})

describe("abbreviateName", () => {
  it.each([
    ["LeBron James", "L. James"],
    ["Jaren Jackson Jr.", "J. Jackson Jr."],
    ["Shai Gilgeous-Alexander", "S. Gilgeous-Alexander"],
    ["  Nikola   Jokić ", "N. Jokić"],
    ["Nene", "Nene"],
    ["", ""]
  ])("abbreviates %j", (name, expected) => {
    expect(abbreviateName(name)).toBe(expected)
  })
})

describe("isClutchTime", () => {
  it.each([
    ["Q4 2:00", true],
    ["Q4 0:00", true],
    ["OT1 1:59", true],
    ["OT12 0:30", true],
    ["Q4 2:01", false],
    ["OT1 5:00", false],
    ["Q3 0:10", false],
    ["Halftime", false],
    ["FINAL", false],
    ["", false]
  ])("%j -> %s", (text, expected) => {
    expect(isClutchTime(text)).toBe(expected)
  })
})
