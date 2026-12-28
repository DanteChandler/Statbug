import { TeamLogo } from "~shared/TeamLogo"

import { formatPlayClock, gameClockLabel } from "../clock"
import { TimeoutDots } from "./TimeoutDots"

// One team's score; clicking it opens the team's stats. The home side mirrors
// the away side, so both scores sit next to the clock and play.
const TeamTab = ({
  team,
  color,
  mirrored,
  showTimeouts,
  isExpanded,
  onToggle
}: {
  team: any
  color: string
  mirrored: boolean
  showTimeouts: boolean
  isExpanded: boolean
  onToggle: () => void
}) => (
  <div
    onClick={onToggle}
    style={{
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
    <TeamLogo tricode={team.tricode} size={20} />
    <span style={{ fontSize: "14px", fontWeight: 700, whiteSpace: "nowrap" }}>
      {team.tricode}
    </span>
    {showTimeouts && <TimeoutDots count={team.timeouts} />}
    <span
      style={{
        fontSize: "8px",
        color: "rgba(255,255,255,0.5)",
        transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
        transition: "transform 0.2s"
      }}>
      ▼
    </span>
    <span
      style={{
        [mirrored ? "marginRight" : "marginLeft"]: "auto",
        fontSize: "22px",
        fontWeight: 700,
        lineHeight: 1,
        fontVariantNumeric: "tabular-nums",
        textShadow: "0 1px 3px rgba(0,0,0,0.6)"
      }}>
      {team.score}
    </span>
  </div>
)

// The strip under the cards: both scores, the game clock and the latest play
export const PlayByPlayStrip = ({
  data,
  clockSeconds,
  awayColor,
  homeColor,
  showTimeouts,
  expandedTeams,
  onToggleTeam
}: {
  data: any
  clockSeconds: number
  awayColor: string
  homeColor: string
  showTimeouts: boolean
  expandedTeams: Set<string>
  onToggleTeam: (team: "away" | "home") => void
}) => {
  const clockLabel = gameClockLabel(data.gameStatus, data.period, clockSeconds)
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
        showTimeouts={showTimeouts}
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
        {clockLabel && (
          <span
            style={{
              flexShrink: 0,
              padding: "3px 8px",
              borderRadius: "4px",
              backgroundColor: "#fff",
              color: "#15181e",
              fontSize: "13px",
              fontWeight: 700,
              lineHeight: 1,
              fontVariantNumeric: "tabular-nums"
            }}>
            {clockLabel}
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
        {playClockLabel && (
          <span
            style={{
              fontSize: "11px",
              color: "rgba(255,255,255,0.55)",
              flexShrink: 0
            }}>
            {playClockLabel}
          </span>
        )}
      </div>

      <TeamTab
        team={data.homeTeam}
        color={homeColor}
        mirrored={true}
        showTimeouts={showTimeouts}
        isExpanded={expandedTeams.has("home")}
        onToggle={() => onToggleTeam("home")}
      />
    </div>
  )
}
