import { describe, expect, it, vi } from "vitest"

import {
  currentEspnSeason,
  DEFAULT_SETTINGS,
  getSettings,
  normalizeDisplayMode,
  normalizeFourthStatMode,
  parseEspnLeagueUrl,
  setSetting
} from "~shared/settings"

import { createChromeMock } from "../helpers/chrome"

describe("normalizers", () => {
  it.each(["off", "statbug", "fantasy", "both"])("keeps mode %s", (mode) => {
    expect(normalizeDisplayMode(mode)).toBe(mode)
  })

  it.each([undefined, null, "", "BOTH", 1])(
    "falls back to statbug for %j",
    (mode) => {
      expect(normalizeDisplayMode(mode)).toBe("statbug")
    }
  )

  it("normalizes the 4th stat mode", () => {
    expect(normalizeFourthStatMode("fouls")).toBe("fouls")
    expect(normalizeFourthStatMode("fpts")).toBe("fpts")
    expect(normalizeFourthStatMode("other")).toBe("fouls")
    expect(normalizeFourthStatMode(undefined)).toBe("fouls")
  })
})

describe("parseEspnLeagueUrl", () => {
  const config = { leagueId: "123456", teamId: 1, seasonId: 2027 }
  const query = "leagueId=123456&teamId=1&seasonId=2027"

  it.each([
    [`https://fantasy.espn.com/basketball/team?${query}`],
    [`  https://fantasy.espn.com/basketball/team?${query}\n`],
    [
      "https://fantasy.espn.com/basketball/team?seasonId=2027&teamId=1&leagueId=123456&view=x#top"
    ],
    [`https://espn.com/team?${query}`],
    [`https://FANTASY.ESPN.COM/team?${query}`]
  ])("parses %j", (url) => {
    expect(parseEspnLeagueUrl(url)).toEqual(config)
  })

  it.each(["", "&seasonId="])("leaves out a missing season (%j)", (suffix) => {
    expect(
      parseEspnLeagueUrl(
        `https://fantasy.espn.com/basketball/team?leagueId=123456&teamId=1${suffix}`
      )
    ).toEqual({ leagueId: "123456", teamId: 1 })
  })

  it.each([
    ["", "empty"],
    ["not a url", "not a URL"],
    [`fantasy.espn.com/team?${query}`, "no protocol"],
    [`https://notespn.com/team?${query}`, "lookalike domain"],
    [`https://espn.com.evil.test/team?${query}`, "ESPN as a subdomain"],
    ["https://fantasy.espn.com/team?teamId=1&seasonId=2027", "no league"],
    ["https://fantasy.espn.com/team?leagueId=1&seasonId=2027", "no team"],
    [
      "https://fantasy.espn.com/team?leagueId=1&teamId=1&seasonId=abc",
      "non-numeric season"
    ],
    [
      "https://fantasy.espn.com/team?leagueId=abc&teamId=1&seasonId=2027",
      "non-numeric league"
    ],
    [
      "https://fantasy.espn.com/team?leagueId=1&teamId=0&seasonId=2027",
      "team 0"
    ],
    [
      "https://fantasy.espn.com/team?leagueId=1&teamId=1.5&seasonId=2027",
      "fractional team"
    ]
  ])("rejects %j (%s)", (url) => {
    expect(parseEspnLeagueUrl(url)).toBeNull()
  })
})

describe("currentEspnSeason", () => {
  it.each([
    [new Date(2026, 8, 30), 2026],
    [new Date(2026, 9, 1), 2027],
    [new Date(2026, 11, 31), 2027],
    [new Date(2027, 0, 1), 2027],
    [new Date(2027, 5, 15), 2027]
  ])("on %s is %i", (now, season) => {
    expect(currentEspnSeason(now)).toBe(season)
  })
})

describe("getSettings and setSetting", () => {
  it("returns defaults when nothing is stored", async () => {
    vi.stubGlobal("chrome", createChromeMock().chrome)
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it("returns defaults when storage is unavailable", async () => {
    vi.stubGlobal("chrome", undefined)
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS)
    expect(() => setSetting("displayMode", "off")).not.toThrow()
  })

  it("normalizes invalid stored values", async () => {
    const mock = createChromeMock({
      displayMode: "bogus",
      fourthStatMode: "fpts",
      espnLeagueUrl: 42
    })
    vi.stubGlobal("chrome", mock.chrome)
    expect(await getSettings()).toEqual({
      ...DEFAULT_SETTINGS,
      fourthStatMode: "fpts"
    })
  })

  it.each([
    [undefined, true],
    [true, true],
    [false, false]
  ])("streak effects stored as %s", async (streakEffects, expected) => {
    vi.stubGlobal("chrome", createChromeMock({ streakEffects }).chrome)
    expect((await getSettings()).streakEffects).toBe(expected)
  })

  it("writes a single key", () => {
    const { chrome, store } = createChromeMock()
    vi.stubGlobal("chrome", chrome)
    setSetting("fourthStatMode", "fpts")
    expect(store).toEqual({ fourthStatMode: "fpts" })
  })
})
