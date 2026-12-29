// Decides which top-bar animations a new boxscore triggers, and what the 4th
// stat slot shows.

import { calculateEspnFantasyPoints } from "~fantasy/scoring"
import type { FourthStatMode } from "~shared/types"

// Events that temporarily take over the 4th stat slot
export type SlotStat = "blk" | "stl" | "tov" | "foul4" | "foul5" | "pf"

export type StatChange =
  | { type: "score"; playerId: string; tricode: string }
  | { type: "reb"; playerId: string }
  | { type: "ast"; playerId: string }
  | { type: "slot"; playerId: string; stat: SlotStat }

/**
 * Compares a team's on-court players with the previous snapshot. Players who
 * just came on court have nothing to compare with and are skipped. When one
 * player has several slot events, the last one wins the slot.
 */
export const detectStatChanges = (
  currTeam: any,
  prevTeam: any,
  mode: FourthStatMode
): StatChange[] => {
  const changes: StatChange[] = []
  currTeam.onCourt?.forEach((p: any) => {
    const pp = prevTeam.onCourt?.find((x: any) => x.id === p.id)
    if (!pp) return
    const playerId = p.id
    const slot = (stat: SlotStat) =>
      changes.push({ type: "slot", playerId, stat })

    if (p.pts > pp.pts)
      changes.push({ type: "score", playerId, tricode: currTeam.tricode })
    if (p.reb > pp.reb) changes.push({ type: "reb", playerId })
    if (p.ast > pp.ast) changes.push({ type: "ast", playerId })
    if (p.blk > pp.blk) slot("blk")
    if (p.stl > pp.stl) slot("stl")
    if (p.tov > pp.tov) slot("tov")

    // Foul handling depends on the 4th-slot mode
    if (mode === "fpts") {
      // FPTS mode: every personal foul is a transient 10s event
      if (p.fouls > pp.fouls) slot("pf")
    } else {
      // Foul danger (4th foul)
      if (p.fouls === 4 && pp.fouls < 4) slot("foul4")
      // 5th foul or later
      if (p.fouls >= 5 && pp.fouls < 5) slot("foul5")
    }
  })
  return changes
}

// Label, value and styling for the 4th stat slot
export const getFourthStat = (
  p: any,
  activeStat: SlotStat | undefined,
  mode: FourthStatMode
) => {
  return activeStat
    ? {
        blk: {
          label: "BLK",
          value: p.blk,
          color: "#00ff00",
          anim: "statGreenPulse 0.5s ease-out"
        },
        stl: {
          label: "STL",
          value: p.stl,
          color: "#00ff00",
          anim: "statGreenPulse 0.5s ease-out"
        },
        tov: {
          label: "TOV",
          value: p.tov,
          color: "#ff4757",
          anim: "statRedPulse 0.5s ease-out"
        },
        foul4: {
          label: "PF",
          value: p.fouls,
          color: "#ffdd00",
          anim: "statYellowPulse 0.5s ease-out"
        },
        foul5: {
          label: "PF",
          value: p.fouls,
          color: "#ff4757",
          anim: "statRedPulse 0.5s ease-out"
        },
        // FPTS mode: every foul flashes PF, escalating color with foul count
        pf: {
          label: "PF",
          value: p.fouls,
          color:
            p.fouls >= 5
              ? "#ff4757"
              : p.fouls >= 4
                ? "#ffdd00"
                : "rgba(255,255,255,0.9)",
          anim:
            p.fouls >= 5
              ? "statRedPulse 0.5s ease-out"
              : "statYellowPulse 0.5s ease-out"
        }
      }[activeStat]
    : mode === "fpts"
      ? {
          label: "FPTS",
          value: calculateEspnFantasyPoints(p),
          color: "rgba(255,255,255,0.9)",
          anim: "none"
        }
      : {
          label: "PF",
          value: p.fouls,
          color:
            p.fouls >= 5
              ? "#ff4757"
              : p.fouls >= 4
                ? "#ffdd00"
                : "rgba(255,255,255,0.9)",
          anim: "none"
        }
}
