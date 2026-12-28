import type { FantasyPlayer, FantasyStatLine } from "~shared/types"

const n = (v: unknown): number => {
  const num = Number(v)
  return Number.isFinite(num) ? num : 0
}

/**
 * ESPN standard H2H Points scoring:
 * PTS*1 + 3PM*1 - FGA*1 + FGM*2 - FTA*1 + FTM*1 + REB*1 + AST*2 + STL*4 + BLK*4 - TOV*2
 */
export const calculateEspnFantasyPoints = (
  stats: FantasyStatLine | null | undefined
): number => {
  if (!stats) return 0
  const threePm = n(stats.tpm ?? stats.fg3m)
  const tov = n(stats.tov ?? stats.to ?? stats.turnovers)
  return (
    n(stats.pts) +
    threePm -
    n(stats.fga) +
    n(stats.fgm) * 2 -
    n(stats.fta) +
    n(stats.ftm) +
    n(stats.reb) +
    n(stats.ast) * 2 +
    n(stats.stl) * 4 +
    n(stats.blk) * 4 -
    tov * 2
  )
}

const statusRank = { live: 0, pre: 1, final: 2 } as const

/**
 * Sidebar ordering: live games first (FPTS desc), upcoming games next
 * (by tip-off time), finished games last (FPTS desc). Ties break by name.
 */
export const sortFantasyPlayers = (players: FantasyPlayer[]): FantasyPlayer[] =>
  [...players].sort((a, b) => {
    const rank = statusRank[a.status] - statusRank[b.status]
    if (rank !== 0) return rank
    if (a.status === "pre") {
      const ta = Date.parse(a.tipoffUtc) || 0
      const tb = Date.parse(b.tipoffUtc) || 0
      if (ta !== tb) return ta - tb
    } else if (a.fpts !== b.fpts) {
      return b.fpts - a.fpts
    }
    return a.name.localeCompare(b.name)
  })

// "LeBron James" -> "L. James", "Jaren Jackson Jr." -> "J. Jackson Jr."
export const abbreviateName = (fullName: string): string => {
  const parts = (fullName || "").trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) return fullName || ""
  return `${parts[0][0]}. ${parts.slice(1).join(" ")}`
}

// True in the final 2 minutes of the 4th quarter or any overtime
export const isClutchTime = (statusText: string): boolean => {
  const m = statusText.match(/^(Q4|OT\d+) (\d+):(\d{2})$/)
  if (!m) return false
  return parseInt(m[2], 10) * 60 + parseInt(m[3], 10) <= 120
}
