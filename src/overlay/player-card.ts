import { calculateEspnFantasyPoints } from "~fantasy/scoring"
import { formatMinutes } from "~nba/format"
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
  isExpanded: boolean
  onToggle: () => void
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
