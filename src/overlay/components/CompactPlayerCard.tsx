import { BADGE_FONT } from "~shared/theme"

import { getHeadshotFilter, getPlayerDetails } from "../player-card"
import type { PlayerCardProps } from "../player-card"
import { StreakEffects } from "../streaks/StreakEffects"
import { StreakLabel } from "../streaks/StreakLabel"

// Vertical card, used below 1300px
export const CompactPlayerCard = ({
  p,
  teamColor,
  cardBg,
  layout,
  fourthStat,
  fourthStatMode,
  isScorer,
  isRebFlash,
  isAstFlash,
  streak,
  milestoneAt,
  isExpanded,
  onToggle
}: PlayerCardProps) => {
  const { compactPx, shortLabel } = layout

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        flex: "1 1 0",
        minWidth: 0,
        position: "relative",
        isolation: "isolate",
        // Keeps the open dropdown above the strip below
        zIndex: isExpanded ? 10 : undefined,
        textShadow: streak ? "0 1px 2px rgba(0,0,0,0.95)" : undefined,
        borderRight: "1px solid rgba(0,0,0,0.4)",
        cursor: "pointer",
        backgroundColor: isExpanded
          ? `${teamColor}ff`
          : isScorer
            ? `${teamColor}ff`
            : cardBg,
        backgroundImage:
          isExpanded || isScorer
            ? `linear-gradient(160deg, rgba(255,221,0,0.18) 0%, transparent 60%), linear-gradient(to bottom, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0.25) 100%)`
            : `linear-gradient(160deg, rgba(255,255,255,0.07) 0%, transparent 55%), linear-gradient(to bottom, rgba(255,255,255,0.05) 0%, rgba(0,0,0,0.2) 100%)`,
        // Top accent bar instead of left — gold when scoring
        borderTop: `2px solid ${isScorer ? "#ffdd00" : isExpanded ? "#fff" : "transparent"}`,
        overflow: "visible",
        paddingBottom: compactPx(3)
      }}
      onClick={onToggle}>
      <StreakEffects
        streak={streak}
        milestoneAt={milestoneAt}
        variant="player"
      />
      <StreakLabel
        streak={streak}
        milestoneAt={milestoneAt}
        isCompact={true}
        style={{
          position: "absolute",
          top: compactPx(15),
          left: "2px",
          fontSize: compactPx(11),
          padding: "2px 3px"
        }}
      />

      {/* Name — truncated */}
      <span
        style={{
          fontSize: compactPx(11),
          fontWeight: 700,
          color: isScorer ? "#ffdd00" : "white",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          textTransform: "uppercase",
          letterSpacing: "0.2px",
          textShadow: "0 1px 3px rgba(0,0,0,1)",
          lineHeight: 1,
          width: "100%",
          textAlign: "center",
          padding: `${compactPx(2)} ${compactPx(2)} 0`
        }}>
        {p.name}
      </span>

      {/* Headshot — fills width */}
      <div style={{ position: "relative", width: "100%", flexShrink: 0 }}>
        <img
          src={`https://cdn.nba.com/headshots/nba/latest/260x190/${p.id}.png`}
          style={{
            width: "100%",
            height: compactPx(45),
            objectFit: "cover",
            objectPosition: "top center",
            display: "block",
            filter: getHeadshotFilter(isScorer, streak),
            transition: "filter 0.3s"
          }}
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = "none"
          }}
        />
        {/* Jersey badge — bottom left */}
        {p.number && (
          <span
            style={{
              position: "absolute",
              bottom: compactPx(1),
              left: compactPx(1),
              fontFamily: BADGE_FONT,
              fontStretch: "100%",
              fontSize: compactPx(10),
              fontWeight: 700,
              color: "white",
              backgroundColor: "rgba(0,0,0,0.85)",
              borderRadius: "2px",
              padding: `${compactPx(1)} ${compactPx(2)}`,
              lineHeight: 1
            }}>
            #{p.number}
          </span>
        )}
        {/* Position badge — bottom right */}
        {p.position && (
          <span
            style={{
              position: "absolute",
              bottom: compactPx(1),
              right: compactPx(1),
              fontFamily: BADGE_FONT,
              fontStretch: "100%",
              fontSize: compactPx(10),
              fontWeight: 700,
              color: "white",
              backgroundColor: "rgba(0,0,0,0.85)",
              borderRadius: "2px",
              padding: `${compactPx(1)} ${compactPx(2)}`,
              lineHeight: 1
            }}>
            {p.position}
          </span>
        )}
      </div>

      {/* Row: PTS + REB */}
      <div
        style={{
          display: "flex",
          gap: compactPx(4),
          alignItems: "baseline",
          whiteSpace: "nowrap",
          minWidth: 0,
          maxWidth: "100%",
          fontVariantNumeric: "tabular-nums",
          padding: `${compactPx(1)} ${compactPx(2)} 0`
        }}>
        <span
          style={{
            fontSize: compactPx(16),
            fontStretch: "100%",
            fontWeight: 700,
            color: isScorer ? "#00ff00" : isRebFlash ? "white" : "white",
            lineHeight: 1,
            textShadow: "0 1px 3px rgba(0,0,0,0.9)",
            animation: isScorer ? "ptsPulse 0.6s ease-out" : "none"
          }}>
          {p.pts}
        </span>
        <span
          style={{
            fontSize: compactPx(8),
            fontStretch: "100%",
            color: "rgba(255,255,255,0.75)",
            fontWeight: 700
          }}>
          P
        </span>
        <span
          style={{
            fontSize: compactPx(13),
            fontStretch: "100%",
            fontWeight: 700,
            color: isRebFlash ? "#b45cff" : "rgba(255,255,255,0.9)",
            lineHeight: 1,
            textShadow: "0 1px 3px rgba(0,0,0,0.9)",
            animation: isRebFlash ? "statPurplePulse 0.5s ease-out" : "none"
          }}>
          {p.reb}
        </span>
        <span
          style={{
            fontSize: compactPx(8),
            fontStretch: "100%",
            color: "rgba(255,255,255,0.75)",
            fontWeight: 700
          }}>
          R
        </span>
      </div>

      {/* Row: AST + rotating 4th stat */}
      <div
        style={{
          display: "flex",
          gap: compactPx(4),
          alignItems: "baseline",
          whiteSpace: "nowrap",
          minWidth: 0,
          maxWidth: "100%",
          fontVariantNumeric: "tabular-nums",
          padding: `0 ${compactPx(2)}`
        }}>
        <span
          style={{
            fontSize: compactPx(13),
            fontStretch: "100%",
            fontWeight: 700,
            color: isAstFlash ? "#00ccff" : "rgba(255,255,255,0.9)",
            lineHeight: 1,
            textShadow: "0 1px 3px rgba(0,0,0,0.9)",
            animation: isAstFlash ? "statBluePulse 0.5s ease-out" : "none"
          }}>
          {p.ast}
        </span>
        <span
          style={{
            fontSize: compactPx(8),
            fontStretch: "100%",
            color: "rgba(255,255,255,0.75)",
            fontWeight: 700
          }}>
          A
        </span>
        <span
          style={{
            fontSize: compactPx(13),
            fontStretch: "100%",
            fontWeight: 700,
            lineHeight: 1,
            color: fourthStat.color,
            textShadow: "0 1px 3px rgba(0,0,0,0.9)",
            animation: fourthStat.anim
          }}>
          {fourthStat.value}
        </span>
        <span
          style={{
            fontSize: compactPx(8),
            fontStretch: "100%",
            color: "rgba(255,255,255,0.75)",
            fontWeight: 700
          }}>
          {shortLabel(fourthStat.label)}
        </span>
      </div>

      {/* Expanded dropdown */}
      {isExpanded && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            backgroundColor: `${teamColor}f0`,
            backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0.5) 100%)`,
            borderTop: "1px solid rgba(255,255,255,0.15)",
            padding: compactPx(6),
            zIndex: 10,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: `${compactPx(2)} ${compactPx(6)}`
          }}>
          {getPlayerDetails(p, fourthStatMode).map(({ label, value }) => (
            <div
              key={label}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline"
              }}>
              <span
                style={{
                  fontSize: compactPx(9),
                  color: "rgba(255,255,255,0.5)",
                  fontWeight: 700
                }}>
                {label}
              </span>
              <span
                style={{
                  fontSize: compactPx(13),
                  fontStretch: "100%",
                  fontWeight: 700,
                  color: "white"
                }}>
                {value ?? "-"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
