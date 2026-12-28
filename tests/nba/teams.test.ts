import { describe, expect, it } from "vitest"

import { NBA_TEAMS, teamLogoUrl, teamName } from "~nba/teams"
import { NBA_COLORS } from "~overlay/team-colors"

describe("teams", () => {
  it("covers the 30 teams that have a color, with unique IDs", () => {
    expect(Object.keys(NBA_TEAMS).sort()).toEqual(
      Object.keys(NBA_COLORS).sort()
    )
    expect(new Set(Object.values(NBA_TEAMS).map((t) => t.id)).size).toBe(30)
  })

  it("names teams and links their logo", () => {
    expect(teamName("LAL")).toBe("Lakers")
    expect(teamLogoUrl("LAL")).toBe(
      "https://cdn.nba.com/logos/nba/1610612747/primary/D/logo.svg"
    )
  })

  it("falls back to the tricode for a team outside the NBA", () => {
    expect(teamName("LON")).toBe("LON")
    expect(teamLogoUrl("LON")).toBeNull()
  })
})
