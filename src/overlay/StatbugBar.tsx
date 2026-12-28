import { useEffect, useRef, useState } from "react"

import { NO_STREAKS } from "~nba/streaks"
import type { Streaks } from "~nba/streaks"
import { SCOREBOARD_FONT } from "~shared/theme"

import { OVERLAY_KEYFRAMES } from "./animations"
import { CompactPlayerCard } from "./components/CompactPlayerCard"
import { DelayNotice } from "./components/DelayNotice"
import { PlayByPlayStrip } from "./components/PlayByPlayStrip"
import { PlayerCard } from "./components/PlayerCard"
import { TeamStatsDrawer } from "./components/TeamStatsDrawer"
import { getOverlayLayout } from "./layout"
import { getFourthStat } from "./stat-events"
import { prepareEffects } from "./streaks/renderer"
import { NBA_COLORS } from "./team-colors"
import { useBoxscoreFeed } from "./useBoxscoreFeed"

// The bar across the top: ten player cards, the latest play and team stats
export const StatbugBar = () => {
  const {
    data,
    waitingDelayMs,
    displayMode,
    fourthStatMode,
    statEvents,
    scoringPlayerId,
    rebFlashId,
    astFlashId,
    streakEffects,
    milestones
  } = useBoxscoreFeed()
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null)
  const [expandedTeamStats, setExpandedTeamStats] = useState<Set<string>>(
    new Set()
  )
  // Window width, for choosing the compact or wide layout
  const [windowWidth, setWindowWidth] = useState(window.innerWidth)
  const statBugRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth)
    window.addEventListener("resize", handleResize)

    const handleClickOutside = (e: MouseEvent) => {
      if (
        statBugRef.current &&
        !statBugRef.current.contains(e.target as Node)
      ) {
        setExpandedPlayerId(null)
        setExpandedTeamStats(new Set())
      }
    }
    document.addEventListener("mousedown", handleClickOutside)

    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      window.removeEventListener("resize", handleResize)
    }
  }, [])

  const isOn = displayMode === "statbug" || displayMode === "both"
  const isVisible = !!data && isOn
  useEffect(() => {
    if (isVisible && streakEffects) prepareEffects()
  }, [isVisible, streakEffects])

  if (!data && isOn && waitingDelayMs !== null)
    return <DelayNotice delayMs={waitingDelayMs} />
  if (!isVisible) return null

  const awayColor = NBA_COLORS[data.awayTeam.tricode] || "#333"
  const homeColor = NBA_COLORS[data.homeTeam.tricode] || "#333"
  const layout = getOverlayLayout(windowWidth)
  const { isCompact } = layout
  const streaks: Streaks = (streakEffects && data.streaks) || NO_STREAKS
  const Card = isCompact ? CompactPlayerCard : PlayerCard

  // Player details and team stats would overlap, so opening one closes the other
  const togglePlayer = (id: string) => {
    setExpandedPlayerId(expandedPlayerId === id ? null : id)
    setExpandedTeamStats(new Set())
  }

  const toggleTeamStats = (team: "away" | "home") => {
    setExpandedPlayerId(null)
    setExpandedTeamStats((prev) => {
      const next = new Set(prev)
      next.has(team) ? next.delete(team) : next.add(team)
      return next
    })
  }

  const renderTeamPlayers = (players: any[], teamColor: string) =>
    players.map((p: any, i: number) => {
      const isExpanded = expandedPlayerId === p.id
      return (
        <Card
          key={p.id}
          p={p}
          teamColor={teamColor}
          cardBg={i % 2 === 0 ? `${teamColor}ff` : `${teamColor}ee`}
          layout={layout}
          fourthStat={getFourthStat(
            p,
            statEvents.get(p.id)?.stat,
            fourthStatMode
          )}
          fourthStatMode={fourthStatMode}
          isScorer={scoringPlayerId === p.id}
          isRebFlash={rebFlashId === p.id}
          isAstFlash={astFlashId === p.id}
          streak={streaks.players[p.id]}
          milestoneAt={milestones[p.id]}
          isExpanded={isExpanded}
          onToggle={() => togglePlayer(p.id)}
        />
      )
    })

  // Card row height differs between compact and standard
  const cardRowHeight = isCompact ? "auto" : "75px"

  return (
    <div
      id="statbug-topbar"
      ref={statBugRef}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        color: "white",
        fontFamily: SCOREBOARD_FONT,
        fontStretch: "87.5%",
        display: "flex",
        flexDirection: "column",
        zIndex: 2147483647,
        pointerEvents: "none"
      }}>
      {/* ── Row 1: Player cards ── */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          height: cardRowHeight,
          minHeight: isCompact ? "85px" : "75px",
          boxShadow: "0 4px 20px rgba(0,0,0,0.8)"
        }}>
        <div
          style={{
            display: "flex",
            flex: 1,
            minWidth: 0,
            pointerEvents: "auto",
            alignSelf: "stretch"
          }}>
          {renderTeamPlayers(data.awayTeam.onCourt || [], awayColor)}
        </div>
        <div
          style={{
            width: "4px",
            backgroundColor: "#000",
            flexShrink: 0,
            alignSelf: "stretch"
          }}
        />
        <div
          style={{
            display: "flex",
            flex: 1,
            minWidth: 0,
            pointerEvents: "auto",
            alignSelf: "stretch"
          }}>
          {renderTeamPlayers(data.homeTeam.onCourt || [], homeColor)}
        </div>
      </div>

      {/* ── Row 2: Bottom info strip ── */}
      <PlayByPlayStrip
        data={data}
        awayColor={awayColor}
        homeColor={homeColor}
        isCompact={isCompact}
        streaks={streaks}
        milestones={milestones}
        expandedTeams={expandedTeamStats}
        onToggleTeam={toggleTeamStats}
      />

      {/* ── Row 3: Team stats drawers ── */}
      {expandedTeamStats.size > 0 && (
        <div style={{ display: "flex", pointerEvents: "auto" }}>
          <div style={{ flex: 1, overflow: "hidden" }}>
            {expandedTeamStats.has("away") ? (
              <TeamStatsDrawer team={data.awayTeam} color={awayColor} />
            ) : (
              <div
                style={{ height: expandedTeamStats.has("home") ? "auto" : 0 }}
              />
            )}
          </div>
          <div style={{ flex: 1, overflow: "hidden" }}>
            {expandedTeamStats.has("home") ? (
              <TeamStatsDrawer team={data.homeTeam} color={homeColor} />
            ) : (
              <div
                style={{ height: expandedTeamStats.has("away") ? "auto" : 0 }}
              />
            )}
          </div>
        </div>
      )}

      <style>{OVERLAY_KEYFRAMES}</style>
    </div>
  )
}
