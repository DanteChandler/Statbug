import { formatPlayClock } from "../clock"
import { TimeoutDots } from "./TimeoutDots"

// The strip under the cards: a tab for each team, and the latest play
export const PlayByPlayStrip = ({
  data,
  awayColor,
  homeColor,
  showTimeouts,
  expandedTeams,
  onToggleTeam
}: {
  data: any
  awayColor: string
  homeColor: string
  showTimeouts: boolean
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
      {/* Away team tab */}
      <div
        onClick={() => onToggleTeam("away")}
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          gap: "6px",
          padding: "0 10px",
          cursor: "pointer",
          backgroundColor: expandedTeams.has("away")
            ? `${awayColor}ff`
            : `${awayColor}cc`,
          backgroundImage: `linear-gradient(160deg, rgba(255,255,255,0.07) 0%, transparent 55%), linear-gradient(to bottom, rgba(255,255,255,0.05) 0%, rgba(0,0,0,0.2) 100%)`,
          borderTop: "1px solid rgba(255,255,255,0.1)",
          transition: "background-color 0.2s"
        }}>
        <span
          style={{
            fontSize: "10px",
            fontWeight: 900,
            color: "white",
            whiteSpace: "nowrap"
          }}>
          {data.awayTeam.tricode}
        </span>
        {/* Hide timeout dots in compact mode to save space */}
        {showTimeouts && <TimeoutDots count={data.awayTeam.timeouts} />}
        <span
          style={{
            fontSize: "8px",
            color: "rgba(255,255,255,0.4)",
            marginLeft: "auto",
            transform: expandedTeams.has("away")
              ? "rotate(180deg)"
              : "rotate(0deg)",
            transition: "transform 0.2s"
          }}>
          ▲
        </span>
      </div>

      {/* Middle play-by-play */}
      <div
        style={{
          flex: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          backgroundColor: "rgba(0,0,0,0.85)",
          borderTop: "1px solid #222",
          padding: "0 8px",
          overflow: "hidden"
        }}>
        <span
          style={{
            color: "#ff4757",
            fontSize: "9px",
            fontWeight: 900,
            flexShrink: 0
          }}>
          PLAY
        </span>
        {playClockLabel && (
          <span
            style={{
              fontSize: "9px",
              fontWeight: 700,
              color: "rgba(255,255,255,0.45)",
              flexShrink: 0
            }}>
            {playClockLabel}
          </span>
        )}
        <span
          style={{
            fontSize: "10px",
            color: "rgba(255,255,255,0.85)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis"
          }}>
          {data.latestPlay}
        </span>
      </div>

      {/* Home team tab */}
      <div
        onClick={() => onToggleTeam("home")}
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          gap: "6px",
          padding: "0 10px",
          cursor: "pointer",
          justifyContent: "flex-end",
          backgroundColor: expandedTeams.has("home")
            ? `${homeColor}ff`
            : `${homeColor}cc`,
          backgroundImage: `linear-gradient(160deg, rgba(255,255,255,0.07) 0%, transparent 55%), linear-gradient(to bottom, rgba(255,255,255,0.05) 0%, rgba(0,0,0,0.2) 100%)`,
          borderTop: "1px solid rgba(255,255,255,0.1)",
          transition: "background-color 0.2s"
        }}>
        <span
          style={{
            fontSize: "8px",
            color: "rgba(255,255,255,0.4)",
            marginRight: "auto",
            transform: expandedTeams.has("home")
              ? "rotate(180deg)"
              : "rotate(0deg)",
            transition: "transform 0.2s"
          }}>
          ▲
        </span>
        {showTimeouts && <TimeoutDots count={data.homeTeam.timeouts} />}
        <span
          style={{
            fontSize: "10px",
            fontWeight: 900,
            color: "white",
            whiteSpace: "nowrap"
          }}>
          {data.homeTeam.tricode}
        </span>
      </div>
    </div>
  )
}
