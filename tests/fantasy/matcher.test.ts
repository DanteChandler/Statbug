import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  formatLive,
  formatTipoff,
  matchRosterToGames,
  normalizePlayerName
} from "~fantasy/matcher"

import { nbaGame, nbaPlayer, rosterEntry } from "../helpers/factories"

// 00:30 UTC in the test timezone (US Eastern); 12h or 24h depends on the locale
const TIPOFF = /^(7:30\sPM|19:30)$/

const boxscore = (homePlayers: unknown[], overrides = {}) => ({
  G1: {
    ...nbaGame(),
    homeTeam: { teamTricode: "LAL", players: homePlayers },
    awayTeam: { teamTricode: "BOS", players: [] },
    ...overrides
  }
})

beforeEach(() => {
  vi.spyOn(console, "debug").mockImplementation(() => {})
  vi.spyOn(console, "warn").mockImplementation(() => {})
})

describe("normalizePlayerName", () => {
  it.each([
    ["Nikola Jokić", "nikola jokic"],
    ["Luka Dončić", "luka doncic"],
    ["Dario Šarić", "dario saric"],
    ["Đorđe Test", "dorde test"],
    ["Jaren Jackson Jr.", "jaren jackson"],
    ["Robert Williams III", "robert williams"],
    ["Gary Payton II", "gary payton"],
    ["P.J. Washington", "pj washington"],
    ["De'Aaron Fox", "deaaron fox"],
    ["De’Aaron Fox", "deaaron fox"],
    ["Shai Gilgeous-Alexander", "shai gilgeous alexander"],
    ["  LeBron   James ", "lebron james"],
    ["V", "v"],
    ["", ""]
  ])("%j -> %j", (name, expected) => {
    expect(normalizePlayerName(name)).toBe(expected)
  })
})

describe("time formatting", () => {
  it("formats tip-off in local time", () => {
    expect(formatTipoff("2026-12-29T00:30:00Z")).toMatch(TIPOFF)
  })

  it.each([[""], ["not a date"]])("shows TBD for %j", (value) => {
    expect(formatTipoff(value)).toBe("TBD")
  })

  it("formats a live clock", () => {
    expect(formatLive("PT04M12.00S", 3)).toBe("Q3 4:12")
    expect(formatLive("", 3)).toBe("LIVE")
    expect(formatLive("PT04M12.00S", 0)).toBe("LIVE")
  })
})

describe("matchRosterToGames", () => {
  it("attaches stats, clock and FPTS to a live player", () => {
    const [player] = matchRosterToGames(
      [rosterEntry()],
      [nbaGame()],
      boxscore([
        nbaPlayer(
          "LeBron James",
          { points: 10, assists: 3, foulsPersonal: 4 },
          { personId: 2544 }
        )
      ])
    )
    expect(player).toMatchObject({
      nbaPersonId: "2544",
      tricode: "LAL",
      gameId: "G1",
      status: "live",
      statusText: "Q3 4:12",
      period: 3,
      clockSeconds: 252,
      matched: true,
      fpts: 16
    })
    expect(player.stats).toMatchObject({ pts: 10, ast: 3, fouls: 4 })
  })

  it("finds players on the away team", () => {
    const boxscores = boxscore([], {
      awayTeam: { players: [nbaPlayer("Jayson Tatum", { points: 5 })] }
    })
    const [player] = matchRosterToGames(
      [rosterEntry({ fullName: "Jayson Tatum", proTeamId: 2 })],
      [nbaGame()],
      boxscores
    )
    expect(player).toMatchObject({ tricode: "BOS", matched: true, fpts: 5 })
  })

  it("drops players whose team has no game today", () => {
    expect(
      matchRosterToGames([rosterEntry({ proTeamId: 7 })], [nbaGame()], {})
    ).toEqual([])
    expect(matchRosterToGames([rosterEntry()], [], {})).toEqual([])
  })

  it("drops players with an unknown ESPN team", () => {
    expect(
      matchRosterToGames([rosterEntry({ proTeamId: 0 })], [nbaGame()], {})
    ).toEqual([])
  })

  it.each([
    ["no boxscore", {}],
    ["a failed boxscore", { G1: null }],
    ["an empty boxscore", boxscore([])],
    ["no matching name", boxscore([nbaPlayer("Austin Reaves")])]
  ])("keeps a zero-stat card with %s", (_label, boxscores) => {
    const result = matchRosterToGames([rosterEntry()], [nbaGame()], boxscores)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      matched: false,
      nbaPersonId: null,
      status: "live",
      fpts: 0
    })
  })

  describe("name matching", () => {
    const match = (espnName: string, ...boxscoreNames: string[]) => {
      const players = boxscoreNames.map((name, i) =>
        nbaPlayer(name, {}, { personId: i + 1 })
      )
      return matchRosterToGames(
        [rosterEntry({ fullName: espnName })],
        [nbaGame()],
        boxscore(players)
      )[0].nbaPersonId
    }

    it("ignores accents and suffixes", () => {
      expect(match("Luka Doncic", "Luka Dončić")).toBe("1")
      expect(match("Jaren Jackson Jr.", "Jaren Jackson")).toBe("1")
    })

    it("prefers an exact match over another player with the same surname", () => {
      expect(match("Jalen Williams", "Jaylin Williams", "Jalen Williams")).toBe(
        "2"
      )
    })

    it("accepts a shortened first name", () => {
      expect(match("Cam Johnson", "Keldon Johnson", "Cameron Johnson")).toBe(
        "2"
      )
      expect(match("Nicolas Claxton", "Nic Claxton")).toBe("1")
    })

    it("accepts a listed nickname", () => {
      expect(match("Bub Carrington", "Carlton Carrington")).toBe("1")
    })

    it("does not guess between two players with the same surname and initial", () => {
      expect(
        match("J Williams", "Jaylin Williams", "Jalen Williams")
      ).toBeNull()
    })

    it.each([
      ["Jalen Williams", "Jaylin Williams"], // same initial
      ["Keldon Johnson", "Cameron Johnson"],
      ["Bub Johnson", "Carlton Johnson"] // another player's nickname
    ])("does not match %s to %s", (espnName, boxscoreName) => {
      expect(match(espnName, boxscoreName)).toBeNull()
    })
  })

  describe("game status", () => {
    const only = (game: any, boxscores = {}) =>
      matchRosterToGames([rosterEntry()], [game], boxscores)[0]

    it("shows the tip-off time before a game", () => {
      const player = only(nbaGame({ gameStatus: 1, gameClock: "", period: 0 }))
      expect(player.status).toBe("pre")
      expect(player.statusText).toMatch(TIPOFF)
      expect(player).not.toHaveProperty("clockSeconds")
    })

    it("shows FINAL after a game", () => {
      const player = only(nbaGame({ gameStatus: 3 }))
      expect(player).toMatchObject({ status: "final", statusText: "FINAL" })
      expect(player).not.toHaveProperty("clockSeconds")
    })

    it("uses NBA's text when the clock is at zero", () => {
      const player = only(
        nbaGame({ gameClock: "PT00M00.00S", gameStatusText: "Halftime" })
      )
      expect(player.statusText).toBe("Halftime")
      expect(player).not.toHaveProperty("clockSeconds")
    })

    it("prefers the boxscore's fresher clock and status", () => {
      const live = only(
        nbaGame(),
        boxscore([], { period: 4, gameClock: "PT01M00.00S" })
      )
      expect(live.statusText).toBe("Q4 1:00")
      expect(only(nbaGame(), boxscore([], { gameStatus: 3 })).status).toBe(
        "final"
      )
    })
  })
})
