import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  buildRosterUrl,
  ESPN_TEAM_ID_TO_NBA_TRICODE,
  EspnFetchError,
  fetchEspnRoster,
  parseActiveRoster
} from "~fantasy/espn"

const config = { leagueId: "123", teamId: 4, seasonId: 2027 }

const entry = (lineupSlotId: unknown, fullName = "A Player", id = 7) => ({
  lineupSlotId,
  playerId: id,
  playerPoolEntry: { player: { id, fullName, proTeamId: 13 } }
})

const league = (entries: unknown[], extra = {}) => ({
  teams: [
    { id: 1, roster: { entries: [entry(0, "Wrong Team")] } },
    { id: 4, roster: { entries }, ...extra }
  ]
})

const names = (json: unknown) =>
  parseActiveRoster(json, 4).map((p) => p.fullName)

beforeEach(() => {
  vi.spyOn(console, "debug").mockImplementation(() => {})
  vi.spyOn(console, "warn").mockImplementation(() => {})
})

describe("ESPN team map", () => {
  it("covers 30 distinct teams", () => {
    const tricodes = Object.values(ESPN_TEAM_ID_TO_NBA_TRICODE)
    expect(tricodes).toHaveLength(30)
    expect(new Set(tricodes).size).toBe(30)
  })
})

describe("parseActiveRoster", () => {
  it("maps an ESPN entry to a roster entry", () => {
    expect(parseActiveRoster(league([entry(3, "Luka Dončić", 99)]), 4)).toEqual(
      [{ espnId: 99, fullName: "Luka Dončić", proTeamId: 13, lineupSlotId: 3 }]
    )
  })

  it("keeps slots 0 to 11 and drops bench and IR", () => {
    const entries = Array.from({ length: 15 }, (_, slot) =>
      entry(slot, `Slot ${slot}`)
    )
    expect(names(league(entries))).toEqual(
      Array.from({ length: 12 }, (_, slot) => `Slot ${slot}`)
    )
  })

  it("skips unexpected or missing slots", () => {
    expect(
      names(league([entry(-1), entry(15), entry(undefined), entry("0"), null]))
    ).toEqual([])
  })

  it("skips entries without a player name", () => {
    expect(
      names(league([{ lineupSlotId: 0 }, entry(0, ""), entry(1, "Kept")]))
    ).toEqual(["Kept"])
  })

  it("falls back to the entry's playerId", () => {
    const e = {
      lineupSlotId: 0,
      playerId: 55,
      playerPoolEntry: { player: { fullName: "No Id", proTeamId: 2 } }
    }
    expect(parseActiveRoster(league([e]), 4)[0].espnId).toBe(55)
  })

  it("prefers the current scoring period roster", () => {
    expect(
      names(
        league([entry(0, "Season")], {
          rosterForCurrentScoringPeriod: { entries: [entry(0, "Today")] }
        })
      )
    ).toEqual(["Today"])
  })

  it("returns an empty list when the team has no roster", () => {
    expect(parseActiveRoster({ teams: [{ id: 4 }] }, 4)).toEqual([])
  })

  it.each([[null], [{}], [{ teams: [] }], [{ teams: [{ id: 1 }] }]])(
    "throws bad_config when the team is missing from %j",
    (json) => {
      expect(() => parseActiveRoster(json, 4)).toThrow(EspnFetchError)
      try {
        parseActiveRoster(json, 4)
      } catch (err) {
        expect((err as EspnFetchError).status.state).toBe("bad_config")
      }
    }
  )
})

describe("fetchEspnRoster", () => {
  const respondWith = (body: BodyInit, status = 200) => {
    const fetchMock = vi.fn(async () => new Response(body, { status }))
    vi.stubGlobal("fetch", fetchMock)
    return fetchMock
  }

  it("builds the roster URL", () => {
    const url = new URL(buildRosterUrl(config))
    expect(url.pathname).toBe(
      "/apis/v3/games/fba/seasons/2027/segments/0/leagues/123"
    )
    expect(url.searchParams.get("forTeamId")).toBe("4")
    expect(url.searchParams.get("view")).toBe("mRoster")
  })

  it("requests the current season when the config has none", () => {
    vi.useFakeTimers({ now: new Date(2027, 10, 5) })
    try {
      expect(buildRosterUrl({ leagueId: "123", teamId: 4 })).toContain(
        "/seasons/2028/"
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it("sends cookies, bypasses the cache and parses the roster", async () => {
    const fetchMock = respondWith(JSON.stringify(league([entry(0, "Starter")])))
    const roster = await fetchEspnRoster(config)
    expect(roster.map((p) => p.fullName)).toEqual(["Starter"])
    expect(fetchMock).toHaveBeenCalledWith(buildRosterUrl(config), {
      method: "GET",
      credentials: "include",
      cache: "no-store"
    })
  })

  it.each([
    [401, "needs_login"],
    [403, "needs_login"],
    [404, "bad_config"],
    [500, "error"]
  ])("maps HTTP %d to %s", async (status, state) => {
    respondWith("{}", status)
    await expect(fetchEspnRoster(config)).rejects.toMatchObject({
      status: { state }
    })
  })

  it("treats an HTML response as a sign-in problem", async () => {
    respondWith("<html>Sign in</html>")
    await expect(fetchEspnRoster(config)).rejects.toMatchObject({
      status: { state: "needs_login" }
    })
  })

  it("reports network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
    await expect(fetchEspnRoster(config)).rejects.toMatchObject({
      status: { state: "error", message: "Could not reach ESPN: offline" }
    })
  })
})
