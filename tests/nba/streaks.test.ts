import { describe, expect, it } from "vitest"

import { getNewMilestones, getStreaks, NO_STREAKS } from "~nba/streaks"
import type { StreakEffect } from "~nba/streaks"

// Plays for LAL (away) and BOS (home). `at` is seconds of game time played.
let order = 0
const play = (at: number, fields: Record<string, unknown> = {}) => {
  const period = at < 2880 ? Math.floor(at / 720) + 1 : 5
  const left = (period <= 4 ? period * 720 : 3180) - at
  const mm = String(Math.floor(left / 60)).padStart(2, "0")
  const ss = (left % 60).toFixed(2).padStart(5, "0")
  return { orderNumber: ++order, period, clock: `PT${mm}M${ss}S`, ...fields }
}
const shot =
  (shotResult: string) =>
  (team: string, at: number, actionType = "2pt", personId = 0) =>
    play(at, { teamTricode: team, actionType, shotResult, personId })
const make = shot("Made")
const miss = shot("Missed")
const times = <T>(n: number, f: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => f(i))
const streaks = (...actions: any[]) => getStreaks(actions.flat(), "LAL", "BOS")

describe("team runs", () => {
  const run = (points: number) =>
    streaks(times(points, () => make("LAL", 10, "freethrow"))).away

  it.each([
    [7, null],
    [8, { level: 0, label: "" }],
    [9, { level: 0, label: "" }],
    [10, { level: 1, label: "10-0 run" }],
    [14, { level: 1, label: "14-0 run" }],
    [15, { level: 2, label: "15-0 run" }],
    [20, { level: 3, label: "20-0 run" }],
    [40, { level: 7, label: "40-0 run" }]
  ])("%d-0", (points, expected) => {
    if (expected)
      expect(run(points)).toMatchObject({ kind: "hot", ...expected })
    else expect(run(points)).toBeNull()
  })

  it("adds up twos, threes, free throws and made heaves", () => {
    const actions = [
      make("BOS", 10, "2pt"),
      make("BOS", 20, "3pt"),
      make("BOS", 30, "freethrow"),
      make("BOS", 40, "heave"),
      make("BOS", 50, "2pt")
    ]
    expect(streaks(actions).home?.label).toBe("11-0 run")
  })

  it("ends when the other team scores, even one free throw", () => {
    const actions = times(6, (i) => make("LAL", i))
    expect(streaks(actions, miss("BOS", 20)).away).not.toBeNull()
    expect(streaks(actions, make("BOS", 20, "freethrow")).away).toBeNull()
  })

  it("hides the other team's cold streak", () => {
    const cold = times(8, (i) => miss("BOS", i))
    expect(streaks(cold).home?.kind).toBe("cold")
    const both = streaks(
      cold,
      times(4, () => make("LAL", 20))
    )
    expect(both.away?.kind).toBe("hot")
    expect(both.home).toBeNull()
  })
})

describe("cold teams", () => {
  it.each([
    [6, null],
    [7, 1],
    [9, 1],
    [10, 2],
    [15, 3],
    [20, 4]
  ])("%d straight misses", (n, level) => {
    const { away } = streaks(times(n, () => miss("LAL", 10)))
    if (level === null) expect(away).toBeNull()
    else
      expect(away).toMatchObject({
        kind: "cold",
        level,
        label: `${n} straight misses`
      })
  })

  it.each([
    [179, null, ""],
    [180, 1, "No points in 3 min"],
    [239, 1, "No points in 3 min"],
    [240, 2, "No points in 4 min"],
    [900, 13, "No points in 15 min"]
  ])("%d seconds without points", (seconds, level, label) => {
    const { away } = streaks(
      make("LAL", 100),
      make("BOS", 100 + seconds),
      play(100 + seconds)
    )
    if (level === null) expect(away).toBeNull()
    else expect(away).toMatchObject({ kind: "cold", level, label })
  })

  it("counts from tip-off when a team has not scored yet", () => {
    const { away } = streaks(make("BOS", 60), play(185))
    expect(away?.label).toBe("No points in 3 min")
  })

  it("shows both reasons, but only the misses in the compact bar", () => {
    const { away } = streaks(
      times(7, (i) => miss("LAL", i)),
      play(200)
    )
    expect(away).toMatchObject({
      level: 2,
      label: "7 straight misses, no points in 3 min",
      shortLabel: "7 straight misses"
    })
  })

  it("free throws end a scoreless spell but not a run of misses", () => {
    const { away } = streaks(
      times(7, (i) => miss("LAL", i)),
      make("LAL", 200, "freethrow")
    )
    expect(away?.label).toBe("7 straight misses")
  })

  it("ignores missed free throws and heaves", () => {
    const heave = play(5, {
      teamTricode: "LAL",
      actionType: "heave",
      shotResult: null
    })
    const { away } = streaks(
      times(6, (i) => miss("LAL", i)),
      miss("LAL", 7, "freethrow"),
      heave
    )
    expect(away).toBeNull()
  })

  it("ends with a basket", () => {
    const { away } = streaks(
      times(9, (i) => miss("LAL", i)),
      make("LAL", 200)
    )
    expect(away).toBeNull()
  })

  it("carries on across quarters and into overtime", () => {
    expect(streaks(make("LAL", 650), play(840)).away?.label).toBe(
      "No points in 3 min"
    )
    expect(streaks(make("LAL", 2800), play(2990)).away?.label).toBe(
      "No points in 3 min"
    )
  })
})

describe("players", () => {
  const james = (...results: [number, boolean][]) =>
    results.map(([at, made]) => (made ? make : miss)("LAL", at, "2pt", 2544))
  const of = (...actions: any[]) => streaks(...actions).players["2544"]

  it("is hot after 3 makes in 3 minutes, not in more", () => {
    expect(of(james([0, true], [90, true], [180, true]))).toMatchObject({
      kind: "hot",
      level: 1,
      label: "3 made"
    })
    expect(of(james([0, true], [90, true], [181, true]))).toBeUndefined()
  })

  it("allows a miss on the way to 3 makes", () => {
    const actions = james([0, true], [20, false], [40, true], [60, true])
    expect(of(actions)?.label).toBe("3 made")
  })

  it.each([
    [4, 1],
    [5, 2],
    [6, 2],
    [7, 3]
  ])("%d quick makes", (n, level) => {
    const actions = james(...times(n, (i): [number, boolean] => [i * 30, true]))
    expect(of(actions)).toMatchObject({ level, label: `${n} made` })
  })

  it("is hot after 5 straight makes, however long they take", () => {
    const slow = (n: number) =>
      james(...times(n, (i): [number, boolean] => [i * 170, true]))
    expect(of(slow(4))).toBeUndefined()
    expect(of(slow(5))?.label).toBe("5 made")
  })

  it("cools off with a miss, and needs 3 new makes", () => {
    const hot: [number, boolean][] = [
      [0, true],
      [10, true],
      [20, true],
      [30, false]
    ]
    expect(of(james(...hot))).toBeUndefined()
    expect(of(james(...hot, [40, true], [50, true]))).toBeUndefined()
    const again = james(...hot, [40, true], [50, true], [60, true])
    expect(of(again)?.label).toBe("3 made")
  })

  it("cools off after 3 minutes without a basket", () => {
    const actions = james([0, true], [10, true], [20, true])
    expect(of(actions, play(199))).toBeDefined()
    expect(of(actions, play(200))).toBeUndefined()
  })

  it.each([
    [4, null],
    [5, 1],
    [6, 1],
    [7, 2],
    [9, 3]
  ])("%d straight misses", (n, level) => {
    const effect = of(
      james(...times(n, (i): [number, boolean] => [i * 200, false]))
    )
    if (level === null) expect(effect).toBeUndefined()
    else
      expect(effect).toMatchObject({
        kind: "cold",
        level,
        label: `${n} missed`
      })
  })

  it("free throws do not end or build a player's streak", () => {
    const cold = james(...times(5, (i): [number, boolean] => [i, false]))
    expect(of(cold, make("LAL", 9, "freethrow", 2544))?.label).toBe("5 missed")
    expect(of(cold, miss("LAL", 9, "freethrow", 2544))?.label).toBe("5 missed")
  })

  it("keeps players separate", () => {
    const actions = times(6, (i) => miss("LAL", i, "2pt", i % 2 ? 1 : 2))
    expect(streaks(actions).players).toEqual({})
  })
})

describe("play-by-play data", () => {
  it("handles no plays", () => {
    expect(getStreaks([], "LAL", "BOS")).toEqual(NO_STREAKS)
  })

  it("sorts plays that arrive out of order, without changing the list", () => {
    const actions = [make("BOS", 5), ...times(5, (i) => make("LAL", 10 + i))]
    const shuffled = [...actions.slice(1), actions[0]]
    const copy = [...shuffled]
    expect(getStreaks(shuffled, "LAL", "BOS").away?.label).toBe("10-0 run")
    expect(shuffled).toEqual(copy)
  })

  it("ignores broken clocks and unknown teams", () => {
    const actions = [
      ...times(5, (i) => make("LAL", 10 + i)),
      { orderNumber: ++order, clock: "", period: 1 },
      make("???", 30)
    ]
    expect(getStreaks(actions, "LAL", "BOS").away?.label).toBe("10-0 run")
  })
})

describe("getNewMilestones", () => {
  const effect = (kind: StreakEffect["kind"], level: number): StreakEffect => ({
    kind,
    level,
    label: "",
    shortLabel: ""
  })
  const away = (e: StreakEffect | null) => ({ ...NO_STREAKS, away: e })

  it.each([
    ["starts", null, effect("hot", 1), ["away"]],
    ["warms up", null, effect("hot", 0), []],
    ["leaves the warm-up", effect("hot", 0), effect("hot", 1), ["away"]],
    ["stays the same", effect("hot", 1), effect("hot", 1), []],
    ["grows", effect("cold", 1), effect("cold", 2), ["away"]],
    ["is corrected down", effect("hot", 2), effect("hot", 1), []],
    ["flips", effect("hot", 5), effect("cold", 1), ["away"]],
    ["ends", effect("hot", 1), null, []]
  ])("%s", (_name, before, after, expected) => {
    expect(getNewMilestones(away(after), away(before))).toEqual(expected)
  })

  it("reports players by ID", () => {
    const next = { ...NO_STREAKS, players: { "2544": effect("hot", 1) } }
    expect(getNewMilestones(next, NO_STREAKS)).toEqual(["2544"])
  })
})
