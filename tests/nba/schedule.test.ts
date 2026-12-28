import { describe, expect, it } from "vitest"

import { parseLeagueScheduleCounts } from "~nba/schedule"

const parse = (...gameDates: any[]) =>
  parseLeagueScheduleCounts({ leagueSchedule: { gameDates } })

describe("parseLeagueScheduleCounts", () => {
  it("pads dates and counts games", () => {
    expect(
      parse(
        { gameDate: "1/5/2027 00:00:00", games: [{}, {}] },
        { gameDate: "12/28/2026", games: [] }
      )
    ).toEqual({ "2027-01-05": 2, "2026-12-28": 0 })
  })

  it("counts zero when games is missing", () => {
    expect(parse({ gameDate: "12/28/2026" })).toEqual({ "2026-12-28": 0 })
  })

  it("skips unusable dates", () => {
    expect(parse({ gameDate: "2026-12-28" }, { games: [{}] }, null)).toEqual({})
  })

  it.each([[null], [undefined], [{}]])("returns nothing for %j", (data) => {
    expect(parseLeagueScheduleCounts(data)).toEqual({})
  })
})
