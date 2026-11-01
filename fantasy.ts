import type { FantasyStatLine } from "./types"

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

