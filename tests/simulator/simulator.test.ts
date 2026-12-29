import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  calculateEspnFantasyPoints,
  sortFantasyPlayers
} from "~fantasy/scoring"
import { GameSimulator } from "~simulator"

let sim: GameSimulator
let ticks: any[]
const STEP_MS = 3500

const start = () => sim.start((payload) => ticks.push(payload))
const toStep = (step: number) => vi.advanceTimersByTime(step * STEP_MS)
const player = (payload: any, name: string) =>
  [...payload.awayTeam.onCourt, ...payload.homeTeam.onCourt].find(
    (p: any) => p.name === name
  )
const fantasy = (name: string) =>
  sim.getFantasySnapshot().players.find((p) => p.name === name)!

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T20:00:00Z") })
  sim = new GameSimulator()
  ticks = []
})

afterEach(() => {
  sim.stop()
  vi.useRealTimers()
})

describe("running", () => {
  it("sends the first payload immediately, then one per step", () => {
    start()
    expect(sim.isRunning()).toBe(true)
    expect(ticks).toHaveLength(1)
    vi.advanceTimersByTime(STEP_MS - 1)
    expect(ticks).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(ticks).toHaveLength(2)
  })

  it("stops, and can be stopped twice", () => {
    start()
    sim.stop()
    sim.stop()
    toStep(5)
    expect(sim.isRunning()).toBe(false)
    expect(ticks).toHaveLength(1)
  })

  it("restarts from the beginning with a single timer", () => {
    start()
    toStep(4)
    ticks = []
    start()
    toStep(1)
    expect(ticks).toHaveLength(2)
    expect(ticks[0].awayTeam.score).toBe(102)
  })

  it("loops back to the starting state after 19 steps", () => {
    start()
    toStep(19)
    expect(ticks).toHaveLength(20)
    expect(ticks[19]).toEqual(ticks[0])
    toStep(19)
    expect(ticks[38]).toEqual(ticks[0])
  })
})

describe("main game script", () => {
  beforeEach(() => {
    start()
    toStep(18)
  })

  it.each([
    [1, "L. James", "pts", 3],
    [2, "A. Davis", "reb", 1],
    [3, "A. Reaves", "ast", 1],
    [3, "A. Davis", "pts", 2],
    [4, "D. White", "stl", 1],
    [5, "R. Hachimura", "fouls", 1],
    [6, "J. Brown", "pts", 2],
    [7, "K. Porzingis", "blk", 1],
    [8, "J. Holiday", "ast", 1],
    [8, "J. Tatum", "pts", 3],
    [9, "J. Brown", "fouls", 1],
    [10, "L. James", "pts", 2],
    [12, "L. James", "tpm", 1],
    [14, "J. Tatum", "fga", 2],
    [17, "R. Hachimura", "fga", 4]
  ])("step %d: %s %s +%d", (step, name, stat, change) => {
    expect(player(ticks[step], name)[stat]).toBe(
      player(ticks[step - 1], name)[stat] + change
    )
  })

  it("puts Brown in foul trouble at step 9", () => {
    expect(player(ticks[9], "J. Brown").fouls).toBe(4)
  })

  it("changes the score by exactly the points scored", () => {
    const points = (team: any) =>
      team.onCourt.reduce((sum: number, p: any) => sum + p.pts, 0)
    for (let i = 1; i < ticks.length; i++)
      for (const side of ["awayTeam", "homeTeam"])
        expect(ticks[i][side].score - ticks[i - 1][side].score).toBe(
          points(ticks[i][side]) - points(ticks[i - 1][side])
        )
  })

  it("never moves the clock backwards", () => {
    const clocks = ticks.map((t) => t.clock)
    expect(clocks).toEqual([...clocks].sort().reverse())
  })

  it("totals team stats from the players", () => {
    const { onCourt, teamStats } = ticks[10].homeTeam
    const sum = (key: string) =>
      onCourt.reduce((total: number, p: any) => total + p[key], 0)
    expect(teamStats.fgm).toBe(sum("fgm"))
    expect(teamStats.reb).toBe(teamStats.oreb + teamStats.dreb)
    expect(teamStats.fgPct).toBe(
      `${((sum("fgm") / sum("fga")) * 100).toFixed(1)}%`
    )
  })

  it("sends copies, so later steps do not change earlier payloads", () => {
    expect(player(ticks[0], "L. James").pts).toBe(28)
    expect(player(ticks[10], "L. James").pts).toBe(33)
  })
})

describe("streaks", () => {
  // Everything showing at a step, e.g. { away: "10-0 run", "2544": "3 made" }
  const showing = (step: number) => {
    const { away, home, players } = ticks[step].streaks
    return Object.fromEntries(
      Object.entries<any>({ ...players, away, home })
        .filter(([, effect]) => effect)
        .map(([key, effect]) => [key, effect.label])
    )
  }

  it.each([
    [0, {}],
    [10, {}],
    [11, {}],
    [12, { away: "", "2544": "3 made" }],
    [13, { away: "10-0 run", "2544": "3 made" }],
    [14, { away: "13-0 run", "2544": "3 made", "1628369": "5 missed" }],
    [15, { away: "15-0 run", "1628369": "5 missed" }],
    [16, { "1628369": "5 missed" }],
    [17, { away: "7 straight misses", "1628369": "5 missed" }],
    [
      18,
      {
        away: "10 straight misses, no points in 3 min",
        "1628369": "5 missed"
      }
    ],
    [19, {}]
  ])("step %d", (step, expected) => {
    start()
    toStep(19)
    expect(showing(step)).toEqual(expected)
  })
})

describe("mock fantasy roster", () => {
  beforeEach(start)

  it("has 5 live, 2 upcoming and 2 final players", () => {
    const { players, scoreboardDate, status } = sim.getFantasySnapshot()
    const count = (s: string) => players.filter((p) => p.status === s).length
    expect([count("live"), count("pre"), count("final")]).toEqual([5, 2, 2])
    expect(new Set(players.map((p) => p.espnId)).size).toBe(9)
    expect(scoreboardDate).toBe("2026-12-28")
    expect(status).toEqual({ state: "ok" })
  })

  it("scores players with the real formula", () => {
    for (const p of sim.getFantasySnapshot().players)
      expect(p.fpts).toBe(calculateEspnFantasyPoints(p.stats))
  })

  it("keeps main-game players in sync with the top bar", () => {
    toStep(10)
    expect(fantasy("LeBron James").stats.pts).toBe(
      player(ticks[10], "L. James").pts
    )
    expect(fantasy("LeBron James").statusText).toBe("Q4 7:04")
  })

  it("moves Jokić to the top during the loop", () => {
    const rank = () =>
      sortFantasyPlayers(sim.getFantasySnapshot().players).findIndex(
        (p) => p.name === "Nikola Jokić"
      )
    expect(rank()).toBeGreaterThan(0)
    toStep(10)
    expect(rank()).toBe(0)
  })

  it("takes Giannis to 4, then 5 fouls", () => {
    toStep(3)
    expect(fantasy("Giannis Antetokounmpo").stats.fouls).toBe(4)
    toStep(3)
    expect(fantasy("Giannis Antetokounmpo").stats.fouls).toBe(5)
  })

  it("resets the other games when the loop restarts", () => {
    const first = fantasy("Nikola Jokić")
    toStep(19)
    expect(fantasy("Nikola Jokić")).toEqual(first)
  })
})
