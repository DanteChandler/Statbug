import { describe, expect, it } from "vitest"

import { detectStatChanges, getFourthStat } from "~overlay/stat-events"

import { overlayPlayer } from "../helpers/factories"

const team = (...onCourt: any[]) => ({ tricode: "LAL", onCourt })
const change = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  mode: "fouls" | "fpts" = "fouls"
) =>
  detectStatChanges(
    team(overlayPlayer(after)),
    team(overlayPlayer(before)),
    mode
  )

describe("detectStatChanges", () => {
  it("reports nothing when nothing changed", () => {
    expect(change({}, {})).toEqual([])
  })

  it.each([
    ["pts", { type: "score", playerId: 2544, tricode: "LAL" }],
    ["reb", { type: "reb", playerId: 2544 }],
    ["ast", { type: "ast", playerId: 2544 }],
    ["blk", { type: "slot", playerId: 2544, stat: "blk" }],
    ["stl", { type: "slot", playerId: 2544, stat: "stl" }],
    ["tov", { type: "slot", playerId: 2544, stat: "tov" }]
  ])("reports an increase in %s", (stat, expected) => {
    expect(change({ [stat]: 1 }, { [stat]: 2 })).toEqual([expected])
  })

  it("ignores stat corrections that lower a value", () => {
    const high = { pts: 9, reb: 9, ast: 9, blk: 9, stl: 9, tov: 9, fouls: 3 }
    const low = { pts: 8, reb: 8, ast: 8, blk: 8, stl: 8, tov: 8, fouls: 2 }
    expect(change(high, low)).toEqual([])
    expect(change(high, low, "fpts")).toEqual([])
  })

  it("lists several events with the foul last, so it wins the slot", () => {
    const changes = change(
      { blk: 0, stl: 0, fouls: 3 },
      { blk: 1, stl: 1, fouls: 4 }
    )
    expect(changes.map((c: any) => c.stat)).toEqual(["blk", "stl", "foul4"])
  })

  it.each([
    [2, 3, []],
    [3, 4, ["foul4"]],
    [4, 4, []],
    [4, 5, ["foul5"]],
    [3, 5, ["foul5"]],
    [5, 6, []]
  ])("fouls mode: %d -> %d fouls gives %j", (from, to, expected) => {
    expect(
      change({ fouls: from }, { fouls: to }).map((c: any) => c.stat)
    ).toEqual(expected)
  })

  it.each([
    [0, 1],
    [3, 4],
    [5, 6]
  ])("FPTS mode: %d -> %d fouls flashes PF", (from, to) => {
    expect(change({ fouls: from }, { fouls: to }, "fpts")).toEqual([
      { type: "slot", playerId: 2544, stat: "pf" }
    ])
  })

  it("skips players who just came on court", () => {
    expect(
      detectStatChanges(
        team(overlayPlayer({ id: 1, pts: 30 })),
        team(overlayPlayer({ id: 2, pts: 0 })),
        "fouls"
      )
    ).toEqual([])
  })

  it("copes with missing on-court lists", () => {
    expect(detectStatChanges({}, {}, "fouls")).toEqual([])
    expect(detectStatChanges(team(overlayPlayer()), {}, "fouls")).toEqual([])
  })
})

describe("getFourthStat", () => {
  const p = overlayPlayer({ blk: 3, stl: 4, tov: 5, fouls: 2 })

  it("shows PF or FPTS when idle", () => {
    expect(getFourthStat(p, undefined, "fouls")).toMatchObject({
      label: "PF",
      value: 2,
      anim: "none"
    })
    expect(getFourthStat(overlayPlayer(), undefined, "fpts")).toMatchObject({
      label: "FPTS",
      value: 38,
      anim: "none"
    })
  })

  it.each([
    ["blk", "BLK", 3],
    ["stl", "STL", 4],
    ["tov", "TOV", 5],
    ["foul4", "PF", 2],
    ["foul5", "PF", 2],
    ["pf", "PF", 2]
  ] as const)("event %s shows %s in either mode", (stat, label, value) => {
    for (const mode of ["fouls", "fpts"] as const) {
      const shown = getFourthStat(p, stat, mode)
      expect(shown).toMatchObject({ label, value })
      expect(shown.anim).not.toBe("none")
    }
  })

  it.each([
    [3, "rgba(255,255,255,0.9)"],
    [4, "#ffdd00"],
    [5, "#ff4757"],
    [6, "#ff4757"]
  ])("colors %d fouls", (fouls, color) => {
    const player = overlayPlayer({ fouls })
    expect(getFourthStat(player, undefined, "fouls").color).toBe(color)
    expect(getFourthStat(player, "pf", "fpts").color).toBe(color)
  })
})
