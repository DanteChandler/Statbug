import type { PlasmoCSConfig, PlasmoGetRootContainer } from "plasmo"
import { useEffect, useRef, useState } from "react"

import { calculateEspnFantasyPoints } from "./fantasy"
import FantasySidebar from "./FantasySidebar"
import { formatMinutes } from "./format"
import { normalizeDisplayMode, normalizeFourthStatMode } from "./settings"
import type { DisplayMode, FourthStatMode } from "./types"

// Inject on regular websites so Statbug can overlay whichever streaming tab is selected.
export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"]
}

// Set up a custom root container for the React tree.
// Ensures the overlay stays visible even when the NBA video player goes fullscreen.
export const getRootContainer: PlasmoGetRootContainer = async () => {
  const root = document.createElement("div")
  root.id = "statbug-permanent-root"
  document.body.appendChild(root)
  const handleFullscreen = () => {
    const fsElement =
      document.fullscreenElement || (document as any).webkitFullscreenElement
    if (fsElement) fsElement.appendChild(root)
    else document.body.appendChild(root)
  }
  document.addEventListener("fullscreenchange", handleFullscreen)
  document.addEventListener("webkitfullscreenchange", handleFullscreen)
  return root
}

// Primary colour for each NBA team
const NBA_COLORS: Record<string, string> = {
  ATL: "#E03A3E",
  BOS: "#007A33",
  BKN: "#222222",
  CHA: "#1D1160",
  CHI: "#CE1141",
  CLE: "#860038",
  DAL: "#00538C",
  DEN: "#0E2240",
  DET: "#C8102E",
  GSW: "#1D428A",
  HOU: "#CE1141",
  IND: "#002D62",
  LAC: "#C8102E",
  LAL: "#552583",
  MEM: "#5D76A9",
  MIA: "#98002E",
  MIL: "#00471B",
  MIN: "#0C2340",
  NOP: "#0C2340",
  NYK: "#006BB6",
  OKC: "#007AC1",
  ORL: "#0077C0",
  PHI: "#006BB6",
  PHX: "#1D1160",
  POR: "#E03A3E",
  SAC: "#5A2D81",
  SAS: "#555555",
  TOR: "#CE1141",
  UTA: "#002B5C",
  WAS: "#002B5C"
}

// Which stat is currently being highlighted on a player, and what type of event triggered it
type StatEvent = {
  playerId: string
  stat: "blk" | "stl" | "tov" | "foul4" | "foul5" | "pf"
  expiresAt: number
}

// Formats an ISO clock string into a readable "Q3 5:30" label
const formatPlayClock = (clock: string, period: number): string => {
  if (!clock || !period) return ""
  const match = clock.match(/PT(\d+)M(\d+\.?\d*)S/)
  if (!match) return ""
  const mins = parseInt(match[1])
  const secs = Math.floor(parseFloat(match[2]))
  const quarterLabel = period > 4 ? `OT${period - 4}` : `Q${period}`
  return `${quarterLabel} ${mins}:${secs.toString().padStart(2, "0")}`
}

function StatbugBar() {
  const [data, setData] = useState<any>(null)
  const [displayMode, setDisplayMode] = useState<DisplayMode>("statbug")
  const [fourthStatMode, setFourthStatMode] = useState<FourthStatMode>("fouls")
  // Ref mirror so the long-lived message handler always sees the current mode
  const fourthStatModeRef = useRef<FourthStatMode>("fouls")
  const [displayClock, setDisplayClock] = useState<string>("")
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null)
  const [expandedTeamStats, setExpandedTeamStats] = useState<Set<string>>(
    new Set()
  )

  // Scoring animation — which player and team just scored
  const [scoringPlayerId, setScoringPlayerId] = useState<string | null>(null)
  const [scoringTricode, setScoringTricode] = useState<string | null>(null)

  // Stat event animation — tracks the most recent non-scoring stat event per player
  // Key is playerId, value is the active event
  const [statEvents, setStatEvents] = useState<Map<string, StatEvent>>(
    new Map()
  )

  // Rebound/assist flash — brief positive animation
  const [rebFlashId, setRebFlashId] = useState<string | null>(null)
  const [astFlashId, setAstFlashId] = useState<string | null>(null)

  // Window width for compact mode detection — compact below 1000px
  const [windowWidth, setWindowWidth] = useState(window.innerWidth)

  const prevDataRef = useRef<any>(null)
  const clockAnchorRef = useRef<{
    seconds: number
    receivedAt: number
    running: boolean
    lastClockStr: string
  } | null>(null)
  const statBugRef = useRef<HTMLDivElement>(null)
  // Timers for stat events so we can reset them on repeat events
  const statEventTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  )

  const clockToSeconds = (clockStr: string): number => {
    if (!clockStr) return 0
    const match = clockStr.match(/PT(\d+)M(\d+\.?\d*)S/)
    if (!match) return 0
    return parseInt(match[1]) * 60 + parseFloat(match[2])
  }

  const secondsToDisplay = (secs: number): string => {
    if (secs <= 0) return "0:00"
    const m = Math.floor(secs / 60)
    const s = secs % 60
    if (m === 0) return s.toFixed(1)
    return `${m}:${Math.floor(s).toString().padStart(2, "0")}`
  }

  const formatClock = (clockStr: string): string => {
    if (!clockStr) return "00:00"
    const match = clockStr.match(/PT(\d+)M(\d+\.?\d*)S/)
    if (match) {
      const mins = parseInt(match[1], 10)
      const secs = parseFloat(match[2])
      if (mins === 0) return secs.toFixed(1)
      return `${mins.toString().padStart(2, "0")}:${Math.floor(secs).toString().padStart(2, "0")}`
    }
    return clockStr
  }

  // Triggers a stat event on a player — resets the 10s timer if they already have one
  const triggerStatEvent = (playerId: string, stat: StatEvent["stat"]) => {
    // Clear existing timer for this player if there is one
    const existing = statEventTimers.current.get(playerId)
    if (existing) clearTimeout(existing)

    const expiresAt = Date.now() + 10000
    setStatEvents((prev) =>
      new Map(prev).set(playerId, { playerId, stat, expiresAt })
    )

    // Auto-clear after 10 seconds
    const timer = setTimeout(() => {
      setStatEvents((prev) => {
        const next = new Map(prev)
        next.delete(playerId)
        return next
      })
      statEventTimers.current.delete(playerId)
    }, 10000)
    statEventTimers.current.set(playerId, timer)
  }

  // Applies a 4th-slot mode and drops any in-flight flashes so none leak across modes
  const applyFourthStatMode = (raw: unknown) => {
    const mode = normalizeFourthStatMode(raw)
    if (mode === fourthStatModeRef.current) return
    fourthStatModeRef.current = mode
    setFourthStatMode(mode)
    statEventTimers.current.forEach((t) => clearTimeout(t))
    statEventTimers.current.clear()
    setStatEvents(new Map())
  }

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth)
    window.addEventListener("resize", handleResize)

    try {
      chrome.storage.local.get(["displayMode", "fourthStatMode"], (result) => {
        applyFourthStatMode(result.fourthStatMode)
        if (result.displayMode) {
          const mode = normalizeDisplayMode(result.displayMode)
          setDisplayMode(mode)
          if (mode !== result.displayMode)
            chrome.storage.local.set({ displayMode: mode })
        }
      })
    } catch (e) {}

    // Live-update the 4th-slot mode when toggled from the popup
    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === "local" && changes.fourthStatMode) {
        applyFourthStatMode(changes.fourthStatMode.newValue)
      }
    }
    chrome.storage.onChanged.addListener(handleStorageChange)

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

    const handleMessage = (msg: any) => {
      if (msg.type === "SET_DISPLAY_MODE") {
        setDisplayMode(normalizeDisplayMode(msg.mode))
        return
      }
      if (msg.type !== "UPDATE_BOXSCORE") return

      // The background re-sends the current snapshot every second; only the
      // first copy is new data. Re-processing duplicates would re-anchor the
      // local game clock as "stopped" and freeze it between polls.
      if (msg.fetchedAt && prevDataRef.current?.fetchedAt === msg.fetchedAt)
        return

      const prev = prevDataRef.current

      if (prev) {
        // Helper to detect stat changes on a team's on-court players
        const detectStatChanges = (currTeam: any, prevTeam: any) => {
          currTeam.onCourt?.forEach((p: any) => {
            const pp = prevTeam.onCourt?.find((x: any) => x.id === p.id)
            if (!pp) return

            // Scoring animation
            if (p.pts > pp.pts) {
              setScoringTricode(currTeam.tricode)
              setScoringPlayerId(p.id)
              setTimeout(() => {
                setScoringPlayerId(null)
                setScoringTricode(null)
              }, 2000)
            }

            // Rebound flash — brief purple
            if (p.reb > pp.reb) {
              setRebFlashId(p.id)
              setTimeout(() => setRebFlashId(null), 1500)
            }

            // Assist flash — brief teal
            if (p.ast > pp.ast) {
              setAstFlashId(p.id)
              setTimeout(() => setAstFlashId(null), 1500)
            }

            // Block — triggers rotating 4th stat for 10s
            if (p.blk > pp.blk) triggerStatEvent(p.id, "blk")

            // Steal — triggers rotating 4th stat for 10s
            if (p.stl > pp.stl) triggerStatEvent(p.id, "stl")

            // Turnover — triggers rotating 4th stat for 10s (negative)
            if (p.tov > pp.tov) triggerStatEvent(p.id, "tov")

            // Foul handling depends on the 4th-slot mode
            if (fourthStatModeRef.current === "fpts") {
              // FPTS mode: every personal foul is a transient 10s event
              if (p.fouls > pp.fouls) triggerStatEvent(p.id, "pf")
            } else {
              // Foul danger (4th foul)
              if (p.fouls === 4 && pp.fouls < 4) triggerStatEvent(p.id, "foul4")

              // Fouled out (5th foul)
              if (p.fouls >= 5 && pp.fouls < 5) triggerStatEvent(p.id, "foul5")
            }
          })
        }

        detectStatChanges(msg.awayTeam, prev.awayTeam)
        detectStatChanges(msg.homeTeam, prev.homeTeam)
      }

      const isGameLive = msg.gameStatus === 2
      const clockIsZero = msg.clock === "PT00M00.00S" || !msg.clock
      const clockChanged =
        !clockAnchorRef.current ||
        msg.clock !== clockAnchorRef.current.lastClockStr
      clockAnchorRef.current = {
        seconds: clockToSeconds(msg.clock),
        receivedAt: Date.now(),
        running: isGameLive && !clockIsZero && clockChanged,
        lastClockStr: msg.clock
      }

      prevDataRef.current = msg
      setData(msg)
    }

    chrome.runtime.onMessage.addListener(handleMessage)

    const ticker = setInterval(() => {
      const anchor = clockAnchorRef.current
      if (!anchor || !anchor.running) return
      const elapsed = (Date.now() - anchor.receivedAt) / 1000
      const current = Math.max(0, anchor.seconds - elapsed)
      setDisplayClock(secondsToDisplay(current))
      if (current <= 0) clockAnchorRef.current = { ...anchor, running: false }
    }, 100)

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage)
      chrome.storage.onChanged.removeListener(handleStorageChange)
      document.removeEventListener("mousedown", handleClickOutside)
      window.removeEventListener("resize", handleResize)
      clearInterval(ticker)
      // Clear all stat event timers on unmount
      statEventTimers.current.forEach((t) => clearTimeout(t))
    }
  }, [])

  if (!data || displayMode === "off") return null

  // ── STATBUG MODE ─────────────────────────────────────────────────────────────
  if (displayMode === "statbug" || displayMode === "both") {
    const awayColor = NBA_COLORS[data.awayTeam.tricode] || "#333"
    const homeColor = NBA_COLORS[data.homeTeam.tricode] || "#333"

    // Compact mode kicks in below 1300px — switches to vertical card layout
    const isCompact = windowWidth < 1300
    const compactScale = isCompact
      ? Math.max(0.72, Math.min(1.15, windowWidth / 1000))
      : 1
    const compactPx = (value: number) =>
      `${Number((value * compactScale).toFixed(1))}px`

    // Wide layout: the 10 cards share the window equally, so the text column
    // is roughly (window / 10) minus accent bar, headshot, chevron and padding.
    // When it gets narrow, use short labels and scale the fonts down.
    const wideTextColWidth = windowWidth / 10 - 3 - 55 - 14 - 8
    const tight = !isCompact && wideTextColWidth < 104
    const wideScale = tight
      ? Math.max(0.72, Math.min(1, wideTextColWidth / 96))
      : 1
    const wpx = (value: number) => `${Number((value * wideScale).toFixed(1))}px`
    // "FPTS" is the only 4th-slot label longer than 3 characters
    const shortLabel = (label: string) =>
      label === "FPTS" && (tight || (isCompact && windowWidth < 900))
        ? "FP"
        : label

    const TimeoutDots = ({ count }: { count: number }) => (
      <div style={{ display: "flex", gap: "3px", alignItems: "center" }}>
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            style={{
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              backgroundColor: i < count ? "#ffdd00" : "rgba(255,255,255,0.2)",
              transition: "background-color 0.4s"
            }}
          />
        ))}
      </div>
    )

    const TeamStatsDrawer = ({ team, color }: { team: any; color: string }) => {
      const s = team.teamStats
      const rows = [
        { label: "FG", value: `${s.fgm}/${s.fga}` },
        { label: "FG%", value: s.fgPct },
        { label: "3PM", value: `${s.tpm}/${s.tpa}` },
        { label: "3P%", value: s.tpPct },
        { label: "FT", value: `${s.ftm}/${s.fta}` },
        { label: "FT%", value: s.ftPct },
        { label: "REB", value: s.reb },
        { label: "OREB", value: s.oreb },
        { label: "DREB", value: s.dreb },
        { label: "AST", value: s.ast },
        { label: "TOV", value: s.tov },
        { label: "STL", value: s.stl },
        { label: "BLK", value: s.blk },
        { label: "PITP", value: s.pitp },
        { label: "FB PTS", value: s.fastBreak },
        { label: "2nd CH", value: s.secondChance },
        { label: "BENCH", value: s.benchPts }
      ]
      return (
        <div
          style={{
            backgroundColor: `${color}ee`,
            backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.5) 100%)`,
            borderTop: "1px solid rgba(255,255,255,0.12)",
            padding: "10px 10px 8px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(78px, max-content))",
            justifyContent: "start",
            gap: "5px 14px",
            boxShadow: "0 6px 20px rgba(0,0,0,0.8)"
          }}>
          {rows.map(({ label, value }) => (
            <div
              key={label}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                gap: "5px",
                minWidth: "78px"
              }}>
              <span
                style={{
                  fontSize: "9px",
                  color: "rgba(255,255,255,0.5)",
                  fontWeight: 700
                }}>
                {label}
              </span>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 800,
                  color: "white",
                  textShadow: "0 1px 3px rgba(0,0,0,0.9)"
                }}>
                {value ?? "-"}
              </span>
            </div>
          ))}
        </div>
      )
    }

    const renderTeamPlayers = (players: any[], teamColor: string) =>
      players.map((p: any, i: number) => {
        const isScorer = scoringPlayerId === p.id
        const isExpanded = expandedPlayerId === p.id
        const isRebFlash = rebFlashId === p.id
        const isAstFlash = astFlashId === p.id
        const activeEvent = statEvents.get(p.id)
        const cardBg = i % 2 === 0 ? `${teamColor}ff` : `${teamColor}ee`

        // The 4th stat rotates based on active event — defaults to PF
        const fourthStat = activeEvent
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
            }[activeEvent.stat]
          : fourthStatMode === "fpts"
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

        // ── COMPACT CARD (vertical layout, used when window < 1000px) ──
        if (isCompact) {
          return (
            <div
              key={p.id}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                flex: "1 1 0",
                minWidth: 0,
                position: "relative",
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
              onClick={() => setExpandedPlayerId(isExpanded ? null : p.id)}>
              {/* Name — truncated */}
              <span
                style={{
                  fontSize: compactPx(9),
                  fontWeight: 900,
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
              <div
                style={{ position: "relative", width: "100%", flexShrink: 0 }}>
                <img
                  src={`https://cdn.nba.com/headshots/nba/latest/260x190/${p.id}.png`}
                  style={{
                    width: "100%",
                    height: compactPx(45),
                    objectFit: "cover",
                    objectPosition: "top center",
                    display: "block",
                    filter: isScorer
                      ? "drop-shadow(0 0 6px #ffdd00)"
                      : "drop-shadow(0 1px 3px rgba(0,0,0,0.8))",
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
                      fontSize: compactPx(7),
                      fontWeight: 800,
                      color: "white",
                      backgroundColor: "rgba(0,0,0,0.75)",
                      borderRadius: "2px",
                      padding: `0 ${compactPx(2)}`,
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
                      fontSize: compactPx(7),
                      fontWeight: 800,
                      color: "white",
                      backgroundColor: "rgba(0,0,0,0.75)",
                      borderRadius: "2px",
                      padding: `0 ${compactPx(2)}`,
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
                    fontSize: compactPx(13),
                    fontWeight: 900,
                    color: isScorer
                      ? "#00ff00"
                      : isRebFlash
                        ? "white"
                        : "white",
                    lineHeight: 1,
                    textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                    animation: isScorer ? "ptsPulse 0.6s ease-out" : "none"
                  }}>
                  {p.pts}
                </span>
                <span
                  style={{
                    fontSize: compactPx(7),
                    color: "rgba(255,255,255,0.5)",
                    fontWeight: 700
                  }}>
                  P
                </span>
                <span
                  style={{
                    fontSize: compactPx(11),
                    fontWeight: 800,
                    color: isRebFlash ? "#b45cff" : "rgba(255,255,255,0.9)",
                    lineHeight: 1,
                    textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                    animation: isRebFlash
                      ? "statPurplePulse 0.5s ease-out"
                      : "none"
                  }}>
                  {p.reb}
                </span>
                <span
                  style={{
                    fontSize: compactPx(7),
                    color: "rgba(255,255,255,0.5)",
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
                    fontSize: compactPx(11),
                    fontWeight: 800,
                    color: isAstFlash ? "#00ccff" : "rgba(255,255,255,0.9)",
                    lineHeight: 1,
                    textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                    animation: isAstFlash
                      ? "statBluePulse 0.5s ease-out"
                      : "none"
                  }}>
                  {p.ast}
                </span>
                <span
                  style={{
                    fontSize: compactPx(7),
                    color: "rgba(255,255,255,0.5)",
                    fontWeight: 700
                  }}>
                  A
                </span>
                <span
                  style={{
                    fontSize: compactPx(11),
                    fontWeight: 800,
                    lineHeight: 1,
                    color: fourthStat.color,
                    textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                    animation: fourthStat.anim
                  }}>
                  {fourthStat.value}
                </span>
                <span
                  style={{
                    fontSize: compactPx(7),
                    color: "rgba(255,255,255,0.5)",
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
                  {[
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
                  ].map(({ label, value }) => (
                    <div
                      key={label}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "baseline"
                      }}>
                      <span
                        style={{
                          fontSize: compactPx(8),
                          color: "rgba(255,255,255,0.5)",
                          fontWeight: 700
                        }}>
                        {label}
                      </span>
                      <span
                        style={{
                          fontSize: compactPx(11),
                          fontWeight: 800,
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

        // ── STANDARD CARD (horizontal layout, used when window >= 1000px) ──
        return (
          <div
            key={p.id}
            style={{
              display: "flex",
              flexDirection: "column",
              flex: "1 1 0",
              minWidth: 0,
              position: "relative",
              borderRight: "1px solid rgba(0,0,0,0.4)"
            }}>
            <div
              onClick={() => setExpandedPlayerId(isExpanded ? null : p.id)}
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                height: "75px",
                overflow: "hidden",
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
                    filter: isScorer
                      ? "drop-shadow(0 0 6px #ffdd00)"
                      : "drop-shadow(0 1px 3px rgba(0,0,0,0.8))",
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
                      fontSize: "8px",
                      fontWeight: 800,
                      color: "white",
                      backgroundColor: "rgba(0,0,0,0.75)",
                      borderRadius: "3px",
                      padding: "1px 3px",
                      letterSpacing: "0.3px",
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
                      fontSize: "8px",
                      fontWeight: 800,
                      color: "white",
                      backgroundColor: "rgba(0,0,0,0.75)",
                      borderRadius: "3px",
                      padding: "1px 3px",
                      letterSpacing: "0.3px",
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
                    fontSize: "11px",
                    fontWeight: 900,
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
                      fontSize: wpx(18),
                      fontWeight: 900,
                      color: isScorer ? "#00ff00" : "white",
                      lineHeight: 1,
                      textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                      animation: isScorer ? "ptsPulse 0.6s ease-out" : "none"
                    }}>
                    {p.pts}
                  </span>
                  <span
                    style={{
                      fontSize: wpx(9),
                      color: "rgba(255,255,255,0.55)",
                      fontWeight: 700,
                      marginRight: tight ? "1px" : "3px"
                    }}>
                    {tight ? "P" : "PTS"}
                  </span>
                  <span
                    style={{
                      fontSize: wpx(15),
                      fontWeight: 800,
                      lineHeight: 1,
                      color: isRebFlash ? "#b45cff" : "rgba(255,255,255,0.9)",
                      textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                      animation: isRebFlash
                        ? "statPurplePulse 0.5s ease-out"
                        : "none"
                    }}>
                    {p.reb}
                  </span>
                  <span
                    style={{
                      fontSize: wpx(9),
                      color: "rgba(255,255,255,0.55)",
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
                      fontSize: wpx(15),
                      fontWeight: 800,
                      lineHeight: 1,
                      color: isAstFlash ? "#00ccff" : "rgba(255,255,255,0.9)",
                      textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                      animation: isAstFlash
                        ? "statBluePulse 0.5s ease-out"
                        : "none"
                    }}>
                    {p.ast}
                  </span>
                  <span
                    style={{
                      fontSize: wpx(9),
                      color: "rgba(255,255,255,0.55)",
                      fontWeight: 700,
                      marginRight: tight ? "1px" : "3px"
                    }}>
                    {tight ? "A" : "AST"}
                  </span>
                  <span
                    style={{
                      fontSize: wpx(15),
                      fontWeight: 800,
                      lineHeight: 1,
                      color: fourthStat.color,
                      textShadow: "0 1px 3px rgba(0,0,0,0.9)",
                      animation: fourthStat.anim
                    }}>
                    {fourthStat.value}
                  </span>
                  <span
                    style={{
                      fontSize: wpx(9),
                      color: "rgba(255,255,255,0.55)",
                      fontWeight: 700
                    }}>
                    {shortLabel(fourthStat.label)}
                  </span>
                </div>
              </div>

              {/* Chevron */}
              <span
                style={{
                  fontSize: "10px",
                  color: "rgba(255,255,255,0.4)",
                  paddingRight: "4px",
                  flexShrink: 0,
                  transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform 0.2s"
                }}>
                ▼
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
                {[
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
                ].map(({ label, value }) => (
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
                        fontSize: "9px",
                        color: "rgba(255,255,255,0.5)",
                        fontWeight: 700
                      }}>
                      {label}
                    </span>
                    <span
                      style={{
                        fontSize: "13px",
                        fontWeight: 800,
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
      })

    const playClockLabel = formatPlayClock(
      data.latestPlayClock,
      data.latestPlayPeriod
    )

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
          fontFamily: "'Arial Black', Arial, sans-serif",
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
        <div
          style={{
            display: "flex",
            height: "28px",
            pointerEvents: "auto",
            boxShadow: "0 4px 12px rgba(0,0,0,0.7)"
          }}>
          {/* Away team tab */}
          <div
            onClick={() =>
              setExpandedTeamStats((prev) => {
                const next = new Set(prev)
                next.has("away") ? next.delete("away") : next.add("away")
                return next
              })
            }
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "0 10px",
              cursor: "pointer",
              backgroundColor: expandedTeamStats.has("away")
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
            {!isCompact && <TimeoutDots count={data.awayTeam.timeouts} />}
            <span
              style={{
                fontSize: "8px",
                color: "rgba(255,255,255,0.4)",
                marginLeft: "auto",
                transform: expandedTeamStats.has("away")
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
            onClick={() =>
              setExpandedTeamStats((prev) => {
                const next = new Set(prev)
                next.has("home") ? next.delete("home") : next.add("home")
                return next
              })
            }
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "0 10px",
              cursor: "pointer",
              justifyContent: "flex-end",
              backgroundColor: expandedTeamStats.has("home")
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
                transform: expandedTeamStats.has("home")
                  ? "rotate(180deg)"
                  : "rotate(0deg)",
                transition: "transform 0.2s"
              }}>
              ▲
            </span>
            {!isCompact && <TimeoutDots count={data.homeTeam.timeouts} />}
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

        <style>{`
          @keyframes ptsPulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.18); color: #00ff00; }
            100% { transform: scale(1); }
          }
          @keyframes statGreenPulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #00ff00; text-shadow: 0 0 8px #00ff00; }
            100% { transform: scale(1); }
          }
          @keyframes statPurplePulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #b45cff; text-shadow: 0 0 8px #b45cff; }
            100% { transform: scale(1); }
          }
          @keyframes statRedPulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #ff4757; text-shadow: 0 0 8px #ff4757; }
            100% { transform: scale(1); }
          }
          @keyframes statYellowPulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #ffdd00; text-shadow: 0 0 8px #ffdd00; }
            100% { transform: scale(1); }
          }
          @keyframes statBluePulse {
            0% { transform: scale(1); }
            40% { transform: scale(1.15); color: #00ccff; text-shadow: 0 0 8px #00ccff; }
            100% { transform: scale(1); }
          }
        `}</style>
      </div>
    )
  }

  return null
}

// Both overlays live in the same root container, so both follow it into
// HTML5 fullscreen. The sidebar is a sibling so it renders even when no game
// is selected (the top bar returns null without boxscore data).
export default function StatbugOverlay() {
  const [keepaliveActive, setKeepaliveActive] = useState(false)

  useEffect(() => {
    try {
      chrome.storage.local.get(["displayMode"], (result) => {
        setKeepaliveActive(normalizeDisplayMode(result.displayMode) !== "off")
      })
    } catch {}

    const onStorage = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === "local" && changes.displayMode) {
        setKeepaliveActive(
          normalizeDisplayMode(changes.displayMode.newValue) !== "off"
        )
      }
    }
    const onMessage = (msg: any) => {
      if (msg?.type === "SET_DISPLAY_MODE") {
        setKeepaliveActive(normalizeDisplayMode(msg.mode) !== "off")
      }
    }
    chrome.storage.onChanged.addListener(onStorage)
    chrome.runtime.onMessage.addListener(onMessage)
    return () => {
      chrome.storage.onChanged.removeListener(onStorage)
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [])

  // Keep the MV3 service worker awake while an overlay is active so its
  // 5s polling intervals don't get killed after 30s of idle time.
  useEffect(() => {
    if (!keepaliveActive) return

    let disposed = false
    let port: chrome.runtime.Port | null = null
    let pingTimer: ReturnType<typeof setInterval> | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null

    const clearTimers = () => {
      if (pingTimer) {
        clearInterval(pingTimer)
        pingTimer = null
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
    }

    const connect = () => {
      if (disposed) return
      clearTimers()
      try {
        port = chrome.runtime.connect({ name: "statbug-keepalive" })
        port.onDisconnect.addListener(() => {
          port = null
          clearTimers()
          if (!disposed) reconnectTimer = setTimeout(connect, 1000)
        })
        pingTimer = setInterval(() => {
          try {
            port?.postMessage({ type: "PING" })
          } catch {}
        }, 20000)
      } catch {
        if (!disposed) reconnectTimer = setTimeout(connect, 3000)
      }
    }

    connect()
    return () => {
      disposed = true
      clearTimers()
      try {
        port?.disconnect()
      } catch {}
      port = null
    }
  }, [keepaliveActive])

  return (
    <>
      <StatbugBar />
      <FantasySidebar />
    </>
  )
}
