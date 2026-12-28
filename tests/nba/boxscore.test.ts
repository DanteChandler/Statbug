import { describe, expect, it } from "vitest"

import {
  buildBoxscorePayload,
  getOnCourtPlayers,
  getTeamStats
} from "~nba/boxscore"

import { nbaBoxscoreGame, nbaPlayer } from "../helpers/factories"

describe("getOnCourtPlayers", () => {
  it("keeps at most five on-court players", () => {
    const players = [
      nbaPlayer("On Bench", {}, { oncourt: "0" }),
      ...Array.from({ length: 6 }, (_, i) => nbaPlayer(`Player ${i}`))
    ]
    expect(getOnCourtPlayers({ players }).map((p: any) => p.name)).toEqual([
      "P. 0",
      "P. 1",
      "P. 2",
      "P. 3",
      "P. 4"
    ])
  })

  it("maps every stat", () => {
    const stats = {
      points: 1,
      reboundsTotal: 2,
      assists: 3,
      foulsPersonal: 4,
      fieldGoalsMade: 5,
      fieldGoalsAttempted: 6,
      threePointersMade: 7,
      threePointersAttempted: 8,
      freeThrowsMade: 9,
      freeThrowsAttempted: 10,
      reboundsOffensive: 11,
      steals: 12,
      blocks: 13,
      turnovers: 14,
      plusMinusPoints: -15,
      minutes: "PT34M12.00S"
    }
    const players = [nbaPlayer("LeBron James", stats)]
    expect(getOnCourtPlayers({ players })[0]).toEqual({
      id: 100,
      name: "L. James",
      number: "1",
      position: "G",
      min: "34",
      pts: 1,
      reb: 2,
      ast: 3,
      fouls: 4,
      fgm: 5,
      fga: 6,
      tpm: 7,
      tpa: 8,
      ftm: 9,
      fta: 10,
      oreb: 11,
      stl: 12,
      blk: 13,
      tov: 14,
      plusMinus: -15
    })
  })

  it("uses the calculated minutes and blank badges as fallbacks", () => {
    const players = [
      nbaPlayer(
        "A B",
        { minutes: "", minutesCalculated: "PT12M" },
        { jerseyNum: undefined, position: undefined }
      )
    ]
    expect(getOnCourtPlayers({ players })[0]).toMatchObject({
      min: "12",
      number: "",
      position: ""
    })
  })
})

describe("getTeamStats", () => {
  it("formats percentages and shows a dash for zero", () => {
    expect(getTeamStats(nbaBoxscoreGame().homeTeam)).toMatchObject({
      fgPct: "45.7%",
      tpPct: "-",
      ftPct: "100.0%",
      pitp: 30,
      benchPts: 20
    })
  })
})

describe("buildBoxscorePayload", () => {
  it("uses the latest play that has a description", () => {
    const payload = buildBoxscorePayload(
      nbaBoxscoreGame(),
      [
        { description: "Old", clock: "PT05M00.00S", period: 3 },
        { description: "New" },
        { actionType: "timeout" }
      ],
      123
    )
    expect(payload).toMatchObject({
      type: "UPDATE_BOXSCORE",
      fetchedAt: 123,
      latestPlay: "New",
      latestPlayClock: "",
      latestPlayPeriod: 0
    })
  })

  it.each([
    [1, "Awaiting tip-off..."],
    [2, "Waiting for play data..."],
    [3, "Waiting for play data..."]
  ])("has placeholder text for status %d", (gameStatus, text) => {
    const game = nbaBoxscoreGame({ gameStatus })
    expect(buildBoxscorePayload(game, [], 0).latestPlay).toBe(text)
  })

  it.each([
    ["1", true],
    [1, true],
    ["0", false],
    [undefined, false]
  ])("reads inBonus %j as %s", (inBonus, expected) => {
    const game = nbaBoxscoreGame()
    game.homeTeam.inBonus = inBonus
    expect(buildBoxscorePayload(game, [], 0).homeTeam.inBonus).toBe(expected)
  })
})

describe("streaks in the payload", () => {
  const { awayTeam } = nbaBoxscoreGame()
  const actions = Array.from({ length: 4 }, (_, i) => ({
    orderNumber: i,
    period: 1,
    clock: "PT08M00.00S",
    teamTricode: awayTeam.teamTricode,
    actionType: "3pt",
    shotResult: "Made"
  }))
  const away = (gameStatus: number, plays: any[] = actions) =>
    buildBoxscorePayload({ ...nbaBoxscoreGame(), gameStatus }, plays, 1).streaks
      .away

  it("are included while the game is live", () => {
    expect(away(2)?.label).toBe("12-0 run")
  })

  it("are left out before and after the game, or without plays", () => {
    expect(away(1)).toBeNull()
    expect(away(3)).toBeNull()
    expect(away(2, [])).toBeNull()
  })
})
