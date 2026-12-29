import { describe, expect, it } from "vitest"

import {
  gameScores,
  gameStatusLabel,
  holdBackFinals,
  recordFinals
} from "~popup/game-status"

const game = (gameStatus: number, extra = {}) => ({
  gameStatus,
  awayTeam: { score: 98 },
  homeTeam: { score: 101 },
  ...extra
})

describe("gameStatusLabel", () => {
  it.each([
    [game(2, { gameStatusText: "Q4 2:31 " }), false, "Q4 2:31"],
    [game(2, { gameStatusText: "Q4 2:31" }), true, "Live"],
    [game(2), false, "Live"],
    [game(3, { gameStatusText: "Final/OT" }), true, "Final/OT"],
    [game(3), false, "Final"],
    [game(1), false, "Upcoming"],
    [game(1, { gameTimeUTC: "TBD" }), false, "Upcoming"]
  ])("labels %j (hide live: %s) as %s", (g, hide, label) => {
    expect(gameStatusLabel(g, hide)).toBe(label)
  })

  it("shows the local start time", () => {
    // 12h or 24h, depending on the machine
    expect(
      gameStatusLabel(game(1, { gameTimeUTC: "2026-12-29T00:30:00Z" }), false)
    ).toMatch(/^(7|19):30/)
  })
})

describe("gameScores", () => {
  const scores = { away: 98, home: 101 }

  it.each([
    [1, false, null],
    [2, false, scores],
    [2, true, null],
    [3, true, scores]
  ])("status %i with hide live %s gives %j", (status, hide, expected) => {
    expect(gameScores(game(status), hide)).toEqual(expected)
  })

  it("leaves out missing scores", () => {
    expect(gameScores(game(2, { homeTeam: {} }), false)).toBeNull()
  })
})

describe("finished games", () => {
  const now = Date.parse("2026-12-29T03:00:00Z")
  const final = (gameId: string, gameTimeUTC = "2026-12-29T00:30:00Z") =>
    game(3, { gameId, gameTimeUTC })

  it("remembers when each was first seen, and forgets old ones", () => {
    expect(
      recordFinals([final("a"), final("b"), game(2)], { a: 5, old: 1 }, now)
    ).toEqual({ a: 5, b: now })
  })

  it("holds a new one back until the delay has passed", () => {
    const shown = (seenAt: number) =>
      holdBackFinals([final("a")], { a: seenAt }, 30000, now)[0]
    expect(shown(now - 29999)).toMatchObject({ gameStatus: 2 })
    expect(gameScores(shown(now - 29999), true)).toBeNull()
    expect(gameStatusLabel(shown(now - 29999), true)).toBe("Live")
    expect(shown(now - 30000)).toMatchObject({ gameStatus: 3 })
  })

  it("leaves everything alone without a delay, and old finals always", () => {
    const games = [final("a"), final("old", "2026-12-28T00:30:00Z"), game(2)]
    const seen = { a: now, old: now }
    expect(holdBackFinals(games, seen, 0, now)).toEqual(games)
    expect(holdBackFinals(games, seen, 30000, now).slice(1)).toEqual(
      games.slice(1)
    )
  })
})
