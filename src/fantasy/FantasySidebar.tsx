import { useEffect, useMemo, useRef, useState } from "react"

import { formatPeriodClock } from "~nba/format"
import { normalizeDisplayMode } from "~shared/settings"
import type {
  DisplayMode,
  EspnConfig,
  FantasyPlayer,
  FantasySnapshot,
  FantasyStatus
} from "~shared/types"

import { abbreviateName, isClutchTime, sortFantasyPlayers } from "./scoring"

const STORAGE_COLLAPSED_KEY = "fantasySidebarCollapsed"

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
]

// "2026-11-01" -> "Nov 1" (parsed from the string, so no timezone drift)
const formatSlateDate = (key: string): string => {
  const [, m, d] = key.split("-").map(Number)
  return MONTHS[m - 1] && d ? `${MONTHS[m - 1]} ${d}` : key
}

// Today's date in US Eastern ("YYYY-MM-DD"), the clock NBA.com rolls over on
const todayInEastern = (): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(
    new Date()
  )

// Message shown when the sidebar has nothing to list
const statusMessage = (
  status: FantasyStatus | null,
  hasConfig: boolean,
  hasPlayers: boolean
): { title: string; detail?: string } | null => {
  if (!hasConfig && status?.state !== "ok")
    return {
      title: "No ESPN team",
      detail: "Add your ESPN team URL in the Statbug popup."
    }
  if (!status) return { title: "Loading roster…" }
  switch (status.state) {
    case "needs_login":
      return {
        title: "ESPN sign-in needed",
        detail: "Sign in to ESPN in this Chrome profile."
      }
    case "bad_config":
      return {
        title: "Check ESPN URL",
        detail: status.message || "League or team not found."
      }
    case "error":
      // Keep showing the last good list if we have one
      return hasPlayers
        ? null
        : { title: "ESPN unavailable", detail: status.message }
    case "idle":
      return { title: "Loading roster…" }
    default:
      return hasPlayers
        ? null
        : {
            title: "No games today",
            detail: "None of your active players play today."
          }
  }
}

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

const PlayerCard = ({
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

export default function FantasySidebar() {
  const [displayMode, setDisplayMode] = useState<DisplayMode>("statbug")
  const [espnConfig, setEspnConfig] = useState<EspnConfig | null>(null)
  const [status, setStatus] = useState<FantasyStatus | null>(null)
  const [players, setPlayers] = useState<FantasyPlayer[]>([])
  const [collapsed, setCollapsed] = useState(false)
  const [scoreboardDate, setScoreboardDate] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  // Height of the top Statbug bar, so the sidebar sits below it in "both" mode
  const [topOffset, setTopOffset] = useState(0)
  // Local 1s tick for live game clocks, anchored to each new snapshot
  const [nowMs, setNowMs] = useState(() => Date.now())
  const lastSnapUpdatedAtRef = useRef<number | null>(null)
  const clockAnchorsRef = useRef<
    Map<
      string,
      {
        period: number
        seconds: number
        receivedAt: number
        running: boolean
        lastRaw: number
      }
    >
  >(new Map())

  const visible = displayMode === "fantasy" || displayMode === "both"

  // Settings: display mode, ESPN config, collapsed state
  useEffect(() => {
    try {
      chrome.storage.local.get(
        ["displayMode", "espnConfig", STORAGE_COLLAPSED_KEY],
        (result) => {
          setDisplayMode(normalizeDisplayMode(result.displayMode))
          setEspnConfig(result.espnConfig ?? null)
          setCollapsed(!!result[STORAGE_COLLAPSED_KEY])
        }
      )
    } catch {}

    const onStorage = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area !== "local") return
      if (changes.displayMode)
        setDisplayMode(normalizeDisplayMode(changes.displayMode.newValue))
      if (changes.espnConfig) setEspnConfig(changes.espnConfig.newValue ?? null)
    }
    chrome.storage.onChanged.addListener(onStorage)
    return () => chrome.storage.onChanged.removeListener(onStorage)
  }, [])

  // Fantasy data: live (TV-delayed) pushes plus a one-time hydrate on mount
  useEffect(() => {
    const apply = (snap: FantasySnapshot | null | undefined) => {
      if (!snap) return
      setStatus(snap.status)
      setRefreshing(false)
      // Error snapshots carry no date, so keep the last known one
      if (snap.scoreboardDate) setScoreboardDate(snap.scoreboardDate)
      // Keep the last good list when a later refresh errors
      if (snap.status.state === "ok") {
        // Ignore 1s duplicate broadcasts of the same snapshot so we don't
        // re-anchor running clocks as stopped
        if (snap.updatedAt !== lastSnapUpdatedAtRef.current) {
          lastSnapUpdatedAtRef.current = snap.updatedAt
          const now = Date.now()
          const anchors = clockAnchorsRef.current
          const liveGameIds = new Set<string>()
          for (const p of snap.players) {
            if (
              p.status === "live" &&
              typeof p.period === "number" &&
              typeof p.clockSeconds === "number" &&
              p.clockSeconds > 0
            ) {
              liveGameIds.add(p.gameId)
              const prev = anchors.get(p.gameId)
              const changed =
                !prev ||
                prev.period !== p.period ||
                prev.lastRaw !== p.clockSeconds
              anchors.set(p.gameId, {
                period: p.period,
                seconds: p.clockSeconds,
                receivedAt: now,
                running: changed,
                lastRaw: p.clockSeconds
              })
            }
          }
          for (const gid of Array.from(anchors.keys())) {
            if (!liveGameIds.has(gid)) anchors.delete(gid)
          }
          setNowMs(now)
        }
        setPlayers(snap.players)
      }
    }

    const onMessage = (msg: any) => {
      if (msg?.type === "SET_DISPLAY_MODE")
        setDisplayMode(normalizeDisplayMode(msg.mode))
      else if (msg?.type === "UPDATE_FANTASY") apply(msg as FantasySnapshot)
      else if (msg?.type === "RESET_FANTASY") {
        // Simulator stopped: drop mock cards until real data arrives
        lastSnapUpdatedAtRef.current = null
        clockAnchorsRef.current.clear()
        setPlayers([])
        setStatus(null)
        setScoreboardDate(null)
      }
    }
    chrome.runtime.onMessage.addListener(onMessage)

    try {
      chrome.runtime.sendMessage({ type: "GET_FANTASY" }, (res) => {
        if (chrome.runtime.lastError) return
        apply(res?.snapshot)
      })
    } catch {}

    return () => chrome.runtime.onMessage.removeListener(onMessage)
  }, [displayMode])

  // In "both" mode, track the bottom edge of the top Statbug bar
  useEffect(() => {
    if (displayMode !== "both") {
      setTopOffset(0)
      return
    }
    const measure = () => {
      const bar = document.getElementById("statbug-topbar")
      const bottom = bar ? Math.ceil(bar.getBoundingClientRect().bottom) : 0
      setTopOffset((prev) => (prev === bottom ? prev : bottom))
    }
    measure()
    const timer = setInterval(measure, 300)
    window.addEventListener("resize", measure)
    return () => {
      clearInterval(timer)
      window.removeEventListener("resize", measure)
    }
  }, [displayMode])

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        chrome.storage.local.set({ [STORAGE_COLLAPSED_KEY]: next })
      } catch {}
      return next
    })
  }

  const sorted = useMemo(() => sortFantasyPlayers(players), [players])
  const hasLiveGames = useMemo(
    () => sorted.some((p) => p.status === "live"),
    [sorted]
  )

  // Tick live clocks locally once per second so they don't jump only on 5s polls
  useEffect(() => {
    if (!visible || !hasLiveGames) return
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [visible, hasLiveGames])

  const liveStatusText = (p: FantasyPlayer): string => {
    if (p.status !== "live") return p.statusText
    const anchor = clockAnchorsRef.current.get(p.gameId)
    if (!anchor || !anchor.running) return p.statusText
    const secs = Math.max(
      0,
      anchor.seconds - (nowMs - anchor.receivedAt) / 1000
    )
    return formatPeriodClock(anchor.period, secs)
  }

  // Ask the background for a fresh roster whenever the sidebar becomes visible
  // (page load in fantasy/both mode, or switching the mode to fantasy/both)
  useEffect(() => {
    if (!visible) return
    try {
      chrome.runtime.sendMessage(
        { type: "REFRESH_FANTASY", source: "auto" },
        () => void chrome.runtime.lastError
      )
    } catch {}
  }, [visible])

  const handleRefresh = () => {
    setRefreshing(true)
    const stop = () => setRefreshing(false)
    setTimeout(stop, 4000)
    try {
      chrome.runtime.sendMessage(
        { type: "REFRESH_FANTASY", source: "manual" },
        (res) => {
          if (chrome.runtime.lastError || !res?.ok) stop()
        }
      )
    } catch {
      stop()
    }
  }

  if (!visible) return null

  const slateIsStale = !!scoreboardDate && scoreboardDate !== todayInEastern()
  const message = statusMessage(status, !!espnConfig, sorted.length > 0)
  const maxHeight = `calc(100vh - ${topOffset}px)`

  return (
    <div
      style={{
        position: "fixed",
        top: topOffset,
        right: 0,
        width: "10vw",
        minWidth: "124px",
        maxHeight,
        zIndex: 2147483647,
        pointerEvents: "auto",
        fontFamily: "'Arial Black', Arial, sans-serif",
        color: "white",
        transform: collapsed ? "translateX(100%)" : "translateX(0)",
        transition: "transform 0.25s ease"
      }}>
      {/* Collapse / expand tab: sits outside the panel so it stays visible */}
      <button
        onClick={toggleCollapsed}
        title={collapsed ? "Show fantasy sidebar" : "Hide fantasy sidebar"}
        style={{
          position: "absolute",
          left: "-16px",
          top: "12px",
          width: "16px",
          height: "44px",
          padding: 0,
          border: "1px solid rgba(255,255,255,0.15)",
          borderRight: "none",
          borderRadius: "6px 0 0 6px",
          background: "rgba(15,15,20,0.78)",
          color: "rgba(255,255,255,0.75)",
          fontSize: "12px",
          lineHeight: 1,
          cursor: "pointer",
          backdropFilter: "blur(8px)"
        }}>
        {collapsed ? "‹" : "›"}
      </button>

      <div
        className="statbug-fantasy-scroll"
        style={{
          maxHeight,
          overflowY: "auto",
          background: "rgba(15,15,20,0.78)",
          backdropFilter: "blur(8px)",
          borderLeft: "1px solid rgba(255,255,255,0.12)",
          boxShadow: "-4px 0 20px rgba(0,0,0,0.6)",
          boxSizing: "border-box"
        }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "4px",
            padding: "4px 7px",
            fontSize: "8px",
            fontWeight: 900,
            letterSpacing: "0.8px",
            color: "#00ff00",
            borderBottom: "1px solid rgba(255,255,255,0.12)"
          }}>
          <span>
            FANTASY
            {scoreboardDate && (
              <span
                title={
                  slateIsStale
                    ? `NBA.com is still serving ${formatSlateDate(scoreboardDate)}'s slate (it hasn't rolled over to today's ET date yet)`
                    : `NBA.com slate: ${formatSlateDate(scoreboardDate)}`
                }
                style={{
                  marginLeft: "4px",
                  fontWeight: 700,
                  letterSpacing: 0,
                  color: slateIsStale ? "#ffb020" : "rgba(255,255,255,0.5)"
                }}>
                · {formatSlateDate(scoreboardDate)}
              </span>
            )}
          </span>
          <button
            onClick={handleRefresh}
            title="Refresh roster and scores now"
            style={{
              padding: 0,
              width: "14px",
              height: "14px",
              border: "none",
              background: "transparent",
              color: "rgba(255,255,255,0.6)",
              fontSize: "12px",
              lineHeight: 1,
              cursor: "pointer",
              animation: refreshing
                ? "statbugFantasySpin 0.8s linear infinite"
                : "none"
            }}>
            ↻
          </button>
        </div>

        {message && (
          <div style={{ padding: "12px 8px", textAlign: "center" }}>
            <div style={{ fontSize: "10px", fontWeight: 900 }}>
              {message.title}
            </div>
            {message.detail && (
              <div
                style={{
                  marginTop: "4px",
                  fontSize: "9px",
                  fontWeight: 600,
                  lineHeight: 1.3,
                  color: "rgba(255,255,255,0.6)",
                  fontFamily: "Arial, sans-serif"
                }}>
                {message.detail}
              </div>
            )}
          </div>
        )}

        {sorted.map((p) => (
          <PlayerCard key={p.espnId} p={p} statusText={liveStatusText(p)} />
        ))}
      </div>

      <style>{`
        .statbug-fantasy-scroll { scrollbar-width: none; -ms-overflow-style: none; }
        .statbug-fantasy-scroll::-webkit-scrollbar { display: none; }
        @keyframes statbugFantasySpin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
