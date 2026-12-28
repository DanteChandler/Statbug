import { calculateEspnFantasyPoints } from "~fantasy/scoring"
import { formatMinutes } from "~nba/format"
import type { StreakEffect } from "~nba/streaks"
import type { FourthStatMode } from "~shared/types"

import type { getOverlayLayout } from "./layout"
import type { getFourthStat } from "./stat-events"

// Shared by the wide and compact cards
export type PlayerCardProps = {
  p: any
  teamColor: string
  cardBg: string
  layout: ReturnType<typeof getOverlayLayout>
  fourthStat: ReturnType<typeof getFourthStat>
  fourthStatMode: FourthStatMode
  isScorer: boolean
  isRebFlash: boolean
  isAstFlash: boolean
  streak: StreakEffect | undefined
  // When the streak last reached a milestone (ms)
  milestoneAt: number | undefined
  isExpanded: boolean
  onToggle: () => void
}

// The headshot's glow: gold for a scorer, else warm or icy on a streak
export const getHeadshotFilter = (
  isScorer: boolean,
  streak: StreakEffect | undefined
) => {
  if (isScorer) return "drop-shadow(0 0 6px #ffdd00)"
  if (streak?.kind === "hot") return "drop-shadow(0 0 3px rgba(255,120,20,0.6))"
  if (streak?.kind === "cold")
    return "saturate(0.65) drop-shadow(0 0 5px rgba(160,220,255,0.45))"
  return "drop-shadow(0 1px 3px rgba(0,0,0,0.8))"
}

// Rows in a card's dropdown
export const getPlayerDetails = (p: any, fourthStatMode: FourthStatMode) => [
  { label: "MIN", value: formatMinutes(p.min) },
  // FPTS stays inspectable when the 4th slot shows PF
  ...(fourthStatMode === "fouls"
    ? [
        {
          label: "FPTS",
          value: calculateEspnFantasyPoints(p)
        }
      ]
    : []),
  { label: "FG", value: `${p.fgm}/${p.fga}` },
  { label: "3PT", value: `${p.tpm}/${p.tpa}` },
  { label: "FT", value: `${p.ftm}/${p.fta}` },
  { label: "OREB", value: p.oreb },
  { label: "STL", value: p.stl },
  { label: "BLK", value: p.blk },
  { label: "TO", value: p.tov },
  {
    label: "+/-",
    value: p.plusMinus > 0 ? `+${p.plusMinus}` : p.plusMinus
  }
]
