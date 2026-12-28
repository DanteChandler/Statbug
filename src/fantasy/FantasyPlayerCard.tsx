import type { FantasyPlayer } from "~shared/types"

import { abbreviateName, isClutchTime } from "./scoring"

const pillStyle = (status: FantasyPlayer["status"], statusText: string) => {
  if (status === "live") {
    const clutch = isClutchTime(statusText)
    return {
      color: clutch ? "#ff4757" : "#00ff00",
      background: clutch ? "rgba(255,71,87,0.15)" : "rgba(0,255,0,0.12)",
      border: `1px solid ${clutch ? "#ff4757" : "#00ff00"}`
    }
  }
  if (status === "final")
    return {
      color: "rgba(255,255,255,0.55)",
      background: "rgba(255,255,255,0.08)",
      border: "1px solid rgba(255,255,255,0.2)"
    }
  return {
    color: "rgba(255,255,255,0.5)",
    background: "transparent",
    border: "1px solid rgba(255,255,255,0.15)"
  }
}

export const FantasyPlayerCard = ({
  p,
  statusText
}: {
  p: FantasyPlayer
  statusText: string
}) => {
  const fouls = p.stats.fouls
  const accent =
    p.status === "live"
      ? "#00ff00"
      : p.status === "pre"
        ? "rgba(255,255,255,0.2)"
        : "rgba(255,255,255,0.08)"

  return (
    <div
      title={
        p.matched || p.status === "pre"
          ? p.name
          : `${p.name} (not found in boxscore)`
      }
      style={{
        padding: "6px 7px 6px 6px",
        borderLeft: `3px solid ${accent}`,
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        opacity: p.status === "final" ? 0.7 : 1
      }}>
      {/* Top row: name + tricode, status pill */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "4px",
          minWidth: 0
        }}>
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: "10px",
            fontWeight: 900,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            textShadow: "0 1px 3px rgba(0,0,0,0.9)"
          }}>
          {abbreviateName(p.name)}{" "}
          <span
            style={{
              fontSize: "8px",
              color: "rgba(255,255,255,0.5)",
              fontWeight: 700
            }}>
            {p.tricode}
          </span>
        </span>
        <span
          style={{
            flexShrink: 0,
            fontSize: "8px",
            fontWeight: 800,
            borderRadius: "3px",
            padding: "1px 4px",
            lineHeight: 1.2,
            fontVariantNumeric: "tabular-nums",
            ...pillStyle(p.status, statusText)
          }}>
          {statusText}
        </span>
      </div>

      {/* Main row: FPTS */}
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: "4px",
          marginTop: "2px"
        }}>
        <span
          style={{
            fontSize: "22px",
            fontWeight: 900,
            lineHeight: 1.1,
            textShadow: "0 1px 4px rgba(0,0,0,0.9)"
          }}>
          {p.fpts}
        </span>
        <span
          style={{
            fontSize: "8px",
            fontWeight: 800,
            color: "rgba(255,255,255,0.45)"
          }}>
          FPTS
        </span>
      </div>

      {/* Sub row: slash line + foul trouble */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "4px",
          marginTop: "1px",
          fontSize: "9px",
          fontWeight: 700,
          color: "rgba(255,255,255,0.75)"
        }}>
        <span>
          {p.stats.pts} / {p.stats.reb} / {p.stats.ast}
        </span>
        {fouls >= 4 && (
          <span
            style={{
              fontSize: "8px",
              fontWeight: 900,
              color: fouls >= 5 ? "#ff4757" : "#ffdd00"
            }}>
            PF {fouls}
          </span>
        )}
      </div>
    </div>
  )
}
