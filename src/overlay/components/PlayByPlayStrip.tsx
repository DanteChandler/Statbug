import type { StreakEffect, Streaks } from "~nba/streaks"
import { TeamLogo } from "~shared/TeamLogo"

import { formatPlayClock } from "../clock"
import { StreakEffects } from "../streaks/StreakEffects"
import { StreakLabel } from "../streaks/StreakLabel"
import { Chevron } from "./Chevron"
import { TimeoutDots } from "./TimeoutDots"

// Clicking a team opens its stats. The home side mirrors the away side.
const TeamTab = ({
  team,
  color,
  mirrored,
  isCompact,
  streak,
  milestoneAt,
  isExpanded,
  onToggle
}: {
  team: any
  color: string
  mirrored: boolean
  isCompact: boolean
  streak: StreakEffect | null | undefined
  milestoneAt: number | undefined
  isExpanded: boolean
  onToggle: () => void
}) => (
  <div
    onClick={onToggle}
    style={{
      position: "relative",
      isolation: "isolate",
      flex: 1,
      minWidth: 0,
      display: "flex",
      flexDirection: mirrored ? "row-reverse" : "row",
      alignItems: "center",
      gap: "6px",
      padding: "0 10px",
      cursor: "pointer",
      backgroundColor: isExpanded ? `${color}ff` : `${color}cc`,
      backgroundImage: `linear-gradient(160deg, rgba(255,255,255,0.07) 0%, transparent 55%), linear-gradient(to bottom, rgba(255,255,255,0.05) 0%, rgba(0,0,0,0.2) 100%)`,
      borderTop: "1px solid rgba(255,255,255,0.1)",
      transition: "background-color 0.2s"
    }}>
    <StreakEffects streak={streak} milestoneAt={milestoneAt} variant="team" />
    <TeamLogo tricode={team.tricode} size={20} />
    <span style={{ fontSize: "14px", fontWeight: 700, whiteSpace: "nowrap" }}>
      {team.tricode}
    </span>
    {!isCompact && <TimeoutDots count={team.timeouts} />}
    <StreakLabel
      streak={streak}
      milestoneAt={milestoneAt}
      isCompact={isCompact}
      style={{
        position: "relative",
        fontSize: "12px",
        padding: "4px 8px",
        margin: "0 4px"
      }}
    />
    <span style={{ [mirrored ? "marginRight" : "marginLeft"]: "auto" }}>
      <Chevron isOpen={isExpanded} />
    </span>
  </div>
)

// The strip under the cards: a tab for each team, and the latest play
export const PlayByPlayStrip = ({
  data,
  awayColor,
  homeColor,
  isCompact,
  streaks,
  milestones,
  expandedTeams,
  onToggleTeam
}: {
  data: any
  awayColor: string
  homeColor: string
  isCompact: boolean
  streaks: Streaks
  milestones: Record<string, number>
  expandedTeams: Set<string>
  onToggleTeam: (team: "away" | "home") => void
}) => {
  const playClockLabel = formatPlayClock(
    data.latestPlayClock,
    data.latestPlayPeriod
  )

  return (
    <div
      style={{
        display: "flex",
        height: "28px",
        pointerEvents: "auto",
        boxShadow: "0 4px 12px rgba(0,0,0,0.7)"
      }}>
      <TeamTab
        team={data.awayTeam}
        color={awayColor}
        mirrored={false}
        isCompact={isCompact}
        streak={streaks.away}
        milestoneAt={milestones.away}
        isExpanded={expandedTeams.has("away")}
        onToggle={() => onToggleTeam("away")}
      />

      <div
        style={{
          flex: 2,
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          backgroundColor: "rgba(26,27,30,0.94)",
          borderTop: "1px solid #303237",
          padding: "0 8px",
          overflow: "hidden"
        }}>
        <span
          style={{
            color: "#ff4757",
            fontSize: "12px",
            fontWeight: 700,
            flexShrink: 0
          }}>
          PLAY
        </span>
        {playClockLabel && (
          <span
            style={{
              fontSize: "12px",
              color: "rgba(255,255,255,0.55)",
              flexShrink: 0
            }}>
            {playClockLabel}
          </span>
        )}
        <span
          style={{
            fontSize: "13px",
            color: "rgba(255,255,255,0.9)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis"
          }}>
          {data.latestPlay}
        </span>
      </div>

      <TeamTab
        team={data.homeTeam}
        color={homeColor}
        mirrored={true}
        isCompact={isCompact}
        streak={streaks.home}
        milestoneAt={milestones.home}
        isExpanded={expandedTeams.has("home")}
        onToggle={() => onToggleTeam("home")}
      />
    </div>
  )
}
