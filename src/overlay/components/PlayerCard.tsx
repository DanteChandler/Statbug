import { BADGE_FONT } from "~shared/theme"

import { getHeadshotFilter, getPlayerDetails } from "../player-card"
import type { PlayerCardProps } from "../player-card"
import { StreakEffects } from "../streaks/StreakEffects"
import { StreakLabel } from "../streaks/StreakLabel"
import { Chevron } from "./Chevron"

// Horizontal card, used from 1300px up
export const PlayerCard = ({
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
  const { tight, wideScale, wpx, shortLabel } = layout

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex: "1 1 0",
        minWidth: 0,
        position: "relative",
        borderRight: "1px solid rgba(0,0,0,0.4)"
      }}>
      <div
        onClick={onToggle}
        style={{
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          position: "relative",
          isolation: "isolate",
          height: "75px",
          overflow: "hidden",
          // Keeps the small labels readable over flames and frost
          textShadow: streak ? "0 1px 2px rgba(0,0,0,0.95)" : undefined,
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
          transition: "background-color 0.3s ease"
        }}>
        <StreakEffects
          streak={streak}
          milestoneAt={milestoneAt}
          variant="player"
        />
        <StreakLabel
          streak={streak}
          milestoneAt={milestoneAt}
          isCompact={false}
          style={{
            position: "absolute",
            top: "3px",
            left: "6px",
            fontSize: "12px",
            padding: "2px 4px"
          }}
        />

        {/* Left accent bar */}
        <div
          style={{
            width: "3px",
            alignSelf: "stretch",
            flexShrink: 0,
            backgroundColor: isExpanded
              ? "#ffffff"
              : isScorer
                ? "#ffdd00"
                : "rgba(255,255,255,0.2)",
            transition: "background-color 0.3s"
          }}
        />

        {/* Headshot with badges */}
        <div
          style={{
            position: "relative",
            flexShrink: 0,
            height: "70px",
            width: "55px"
          }}>
          <img
            src={`https://cdn.nba.com/headshots/nba/latest/260x190/${p.id}.png`}
            style={{
              height: "70px",
              width: "55px",
              objectFit: "cover",
              objectPosition: "top center",
              filter: getHeadshotFilter(isScorer, streak),
              transition: "filter 0.3s",
              display: "block"
            }}
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = "none"
            }}
          />
          {p.number && (
            <span
              style={{
                position: "absolute",
                bottom: "2px",
                left: "2px",
                fontFamily: BADGE_FONT,
                fontStretch: "100%",
                fontSize: "11px",
                fontWeight: 700,
                color: "white",
                backgroundColor: "rgba(0,0,0,0.85)",
                borderRadius: "3px",
                padding: "2px 3px",
                lineHeight: 1
              }}>
              #{p.number}
            </span>
          )}
          {p.position && (
            <span
              style={{
                position: "absolute",
                bottom: "2px",
                right: "2px",
                fontFamily: BADGE_FONT,
                fontStretch: "100%",
                fontSize: "11px",
                fontWeight: 700,
                color: "white",
                backgroundColor: "rgba(0,0,0,0.85)",
                borderRadius: "3px",
                padding: "2px 3px",
                lineHeight: 1
              }}>
              {p.position}
            </span>
          )}
        </div>

        {/* Text block */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            paddingLeft: "5px",
            paddingRight: "3px",
            minWidth: 0,
            overflow: "hidden",
            flex: 1,
            gap: "2px"
          }}>
          {/* Name */}
          <span
            style={{
              fontSize: "13px",
              fontWeight: 700,
              color: isScorer ? "#ffdd00" : "white",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              textTransform: "uppercase",
              letterSpacing: "0.2px",
              textShadow: "0 1px 3px rgba(0,0,0,1)",
              lineHeight: 1
            }}>
            {p.name}
          </span>

          {/* PTS + REB */}
          <div
            style={{
              display: "flex",
              gap: `${4 * wideScale}px`,
              alignItems: "baseline",
              whiteSpace: "nowrap",
              minWidth: 0,
              fontVariantNumeric: "tabular-nums"
            }}>
            <span
              style={{
                fontSize: wpx(22),
                fontStretch: "100%",
                fontWeight: 700,
                color: isScorer ? "#00ff00" : "white",
                lineHeight: 1,
                textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                animation: isScorer ? "ptsPulse 0.6s ease-out" : "none"
              }}>
              {p.pts}
            </span>
            <span
              style={{
                fontSize: wpx(10),
                fontStretch: "100%",
                color: "rgba(255,255,255,0.75)",
                fontWeight: 600,
                marginRight: tight ? "1px" : "3px"
              }}>
              {tight ? "P" : "PTS"}
            </span>
            <span
              style={{
                fontSize: wpx(18),
                fontStretch: "100%",
                fontWeight: 700,
                lineHeight: 1,
                color: isRebFlash ? "#b45cff" : "rgba(255,255,255,0.9)",
                textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                animation: isRebFlash ? "statPurplePulse 0.5s ease-out" : "none"
              }}>
              {p.reb}
            </span>
            <span
              style={{
                fontSize: wpx(10),
                fontStretch: "100%",
                color: "rgba(255,255,255,0.75)",
                fontWeight: 700
              }}>
              {tight ? "R" : "REB"}
            </span>
          </div>

          {/* AST + rotating 4th stat */}
          <div
            style={{
              display: "flex",
              gap: `${4 * wideScale}px`,
              alignItems: "baseline",
              whiteSpace: "nowrap",
              minWidth: 0,
              fontVariantNumeric: "tabular-nums"
            }}>
            <span
              style={{
                fontSize: wpx(18),
                fontStretch: "100%",
                fontWeight: 700,
                lineHeight: 1,
                color: isAstFlash ? "#00ccff" : "rgba(255,255,255,0.9)",
                textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                animation: isAstFlash ? "statBluePulse 0.5s ease-out" : "none"
              }}>
              {p.ast}
            </span>
            <span
              style={{
                fontSize: wpx(10),
                fontStretch: "100%",
                color: "rgba(255,255,255,0.75)",
                fontWeight: 600,
                marginRight: tight ? "1px" : "3px"
              }}>
              {tight ? "A" : "AST"}
            </span>
            <span
              style={{
                fontSize: wpx(18),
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
                fontSize: wpx(10),
                fontStretch: "100%",
                color: "rgba(255,255,255,0.75)",
                fontWeight: 700
              }}>
              {shortLabel(fourthStat.label)}
            </span>
          </div>
        </div>

        {/* Chevron */}
        <span style={{ paddingRight: "5px" }}>
          <Chevron isOpen={isExpanded} />
        </span>
      </div>

      {/* Expanded dropdown */}
      {isExpanded && (
        <div
          style={{
            position: "absolute",
            top: "75px",
            left: 0,
            right: 0,
            backgroundColor: `${teamColor}f0`,
            backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0.5) 100%)`,
            borderTop: "1px solid rgba(255,255,255,0.15)",
            borderBottom: "1px solid rgba(0,0,0,0.5)",
            padding: "8px",
            zIndex: 10,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "3px 8px"
          }}>
          {getPlayerDetails(p, fourthStatMode).map(({ label, value }) => (
            <div
              key={label}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                gap: "4px"
              }}>
              <span
                style={{
                  fontSize: "11px",
                  color: "rgba(255,255,255,0.5)",
                  fontWeight: 700
                }}>
                {label}
              </span>
              <span
                style={{
                  fontSize: "15px",
                  fontWeight: 700,
                  color: "white",
                  textShadow: "0 1px 3px rgba(0,0,0,0.9)"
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
