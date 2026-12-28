import { describe, expect, it } from "vitest"

import { parseLeagueSchedule } from "~nba/schedule"

const parse = (...gameDates: any[]) =>
  parseLeagueSchedule({ leagueSchedule: { gameDates } })

describe("parseLeagueSchedule", () => {
  it("pads dates and keeps teams and start times", () => {
    const game = {
      gameId: "G1",
      gameDateTimeUTC: "2027-01-06T00:00:00Z",
      awayTeam: { teamTricode: "CHI", wins: 13 },
      homeTeam: { teamTricode: "ATL", wins: 18 }
    }
    expect(
      parse(
        { gameDate: "1/5/2027 00:00:00", games: [game] },
        { gameDate: "12/28/2026", games: [] }
      )
    ).toEqual({
      "2027-01-05": [
        { away: "CHI", home: "ATL", startsAt: "2027-01-06T00:00:00Z" }
      ],
      "2026-12-28": []
    })
  })

  it("marks undecided teams and times", () => {
    expect(parse({ gameDate: "6/1/2027", games: [{}, null] })).toEqual({
      "2027-06-01": [
        { away: "TBD", home: "TBD", startsAt: "" },
        { away: "TBD", home: "TBD", startsAt: "" }
      ]
    })
  })

  it("has no games when games is missing", () => {
    expect(parse({ gameDate: "12/28/2026" })).toEqual({ "2026-12-28": [] })
  })

  it("skips unusable dates", () => {
    expect(parse({ gameDate: "2026-12-28" }, { games: [{}] }, null)).toEqual({})
  })

  it.each([[null], [undefined], [{}]])("returns nothing for %j", (data) => {
    expect(parseLeagueSchedule(data)).toEqual({})
  })
})
