import { useEffect, useState } from "react"

import {
  normalizeDisplayMode,
  normalizeFourthStatMode,
  parseEspnLeagueUrl,
  setSetting
} from "./settings"
import type { DisplayMode, EspnConfig, FourthStatMode } from "./types"

const SCOREBOARD_URL =
  "https://cdn.nba.com/static/json/liveData/scoreboard/todaysScoreboard_00.json"
const SCOREBOARD_FALLBACK_URL =
  "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA/liveData/scoreboard/todaysScoreboard_00.json"

const fetchScheduleJson = async () => {
  const urls = [SCOREBOARD_URL, SCOREBOARD_FALLBACK_URL]
  const errors: string[] = []

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        cache: "no-store",
        headers: { Accept: "application/json" }
      })

      if (!response.ok) {
        throw new Error(`NBA API returned ${response.status}`)
      }

      return response.json()
    } catch (err) {
      errors.push(`${url}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  throw new Error(`NBA API returned no usable response. ${errors.join(" | ")}`)
}

const LEAGUE_SCHEDULE_URL =
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json"
const LEAGUE_SCHEDULE_FALLBACK_URL =
  "https://cdn.nba.com/static/json/staticData/scheduleLeagueV2.json"

const parseScheduleCounts = (data: any): Record<string, number> => {
  const counts: Record<string, number> = {}
  const gameDates = data?.leagueSchedule?.gameDates || []
  for (const gd of gameDates) {
    const rawDate = gd?.gameDate || ""
    const parts = rawDate.split(" ")[0].split("/")
    if (parts.length === 3) {
      const year = parts[2]
      const month = parts[0].padStart(2, "0")
      const day = parts[1].padStart(2, "0")
      const key = `${year}-${month}-${day}`
      const numGames = Array.isArray(gd.games) ? gd.games.length : 0
      counts[key] = numGames
    }
  }
  return counts
}

const fetchLeagueScheduleJsonDirectly = async (): Promise<
  Record<string, number>
> => {
  const urls = [LEAGUE_SCHEDULE_URL, LEAGUE_SCHEDULE_FALLBACK_URL]
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        headers: { Accept: "application/json" }
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const counts = parseScheduleCounts(data)
      if (chrome?.storage?.local) {
        chrome.storage.local.set({
          leagueScheduleCounts: counts,
          leagueScheduleFetchedAt: Date.now()
        })
      }
      return counts
    } catch (err) {
      console.warn(`Direct schedule fetch failed for ${url}:`, err)
    }
  }
  throw new Error("NBA league schedule could not be loaded directly.")
}

export default function GameSelectorPopup() {
  // --- State Management ---
  const [games, setGames] = useState<any[]>([])
  const [selectedGame, setSelectedGame] = useState<string>("")
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string>("")
  const [latencySeconds, setLatencySeconds] = useState<number>(0)
  const [latencySaved, setLatencySaved] = useState(false)
  const [displayMode, setDisplayMode] = useState<DisplayMode>("statbug")
  const [fourthStatMode, setFourthStatMode] = useState<FourthStatMode>("fouls")
  const [espnLeagueUrl, setEspnLeagueUrl] = useState("")
  const [espnConfig, setEspnConfig] = useState<EspnConfig | null>(null)
  const [calendarDate, setCalendarDate] = useState(() => new Date())
  const [gameCounts, setGameCounts] = useState<Record<string, number>>({})
  const [calendarLoading, setCalendarLoading] = useState(true)
  const [isDevUnlocked, setIsDevUnlocked] = useState(false)
  const [isSimulating, setIsSimulating] = useState(false)
  const [headerClickCount, setHeaderClickCount] = useState(0)

  useEffect(() => {
    const loadSchedule = (data: any) => {
      setGames(data.scoreboard?.games || [])
      setLoading(false)
    }

    const fetchScheduleDirectly = async (reason?: string) => {
      console.warn(
        "Background schedule fetch failed, trying direct fetch:",
        reason
      )

      try {
        // Mirrors the background fetch fallback so the popup can still load games
        // if the service worker is asleep or Chrome drops the message response.
        loadSchedule(await fetchScheduleJson())
      } catch (err) {
        console.error("Direct schedule fetch failed:", err)
        setErrorMsg(
          reason
            ? `Failed to reach NBA servers. ${reason}`
            : "Failed to reach NBA servers."
        )
        setLoading(false)
      }
    }

    const fetchSchedule = () => {
      // Ask the background script to do the heavy lifting
      chrome.runtime.sendMessage({ type: "FETCH_SCHEDULE" }, (response) => {
        if (chrome.runtime.lastError) {
          const reason = chrome.runtime.lastError.message
          console.error("Popup Error:", reason)
          fetchScheduleDirectly(reason)
          return
        }

        if (response && response.success) {
          loadSchedule(response.data)
        } else {
          const reason = response?.error || "Background script did not respond."
          console.error("Popup Error:", reason)
          fetchScheduleDirectly(reason)
        }
      })
    }

    fetchSchedule()

    const loadLeagueSchedule = () => {
      const CACHE_TTL_MS = 24 * 60 * 60 * 1000
      if (chrome?.storage?.local) {
        chrome.storage.local.get(
          ["leagueScheduleCounts", "leagueScheduleFetchedAt"],
          (result) => {
            const hasValidCache =
              result.leagueScheduleCounts &&
              result.leagueScheduleFetchedAt &&
              Date.now() - result.leagueScheduleFetchedAt < CACHE_TTL_MS

            if (hasValidCache) {
              setGameCounts(result.leagueScheduleCounts)
              setCalendarLoading(false)
              return
            }

            chrome.runtime.sendMessage(
              { type: "FETCH_LEAGUE_SCHEDULE" },
              (response) => {
                if (chrome.runtime.lastError || !response?.success) {
                  fetchLeagueScheduleJsonDirectly()
                    .then((counts) => {
                      setGameCounts(counts)
                      setCalendarLoading(false)
                    })
                    .catch((err) => {
                      console.error("League schedule fetch failed:", err)
                      setCalendarLoading(false)
                    })
                } else {
                  setGameCounts(response.counts)
                  setCalendarLoading(false)
                }
              }
            )
          }
        )
      } else {
        fetchLeagueScheduleJsonDirectly()
          .then((counts) => {
            setGameCounts(counts)
            setCalendarLoading(false)
          })
          .catch((err) => {
            console.error("League schedule fetch failed:", err)
            setCalendarLoading(false)
          })
      }
    }

    loadLeagueSchedule()

    try {
      if (chrome?.storage?.local) {
        chrome.storage.local.get(
          [
            "selectedGameId",
            "delaySeconds",
            "displayMode",
            "fourthStatMode",
            "espnLeagueUrl",
            "espnConfig"
          ],
          (result) => {
            if (result.fourthStatMode)
              setFourthStatMode(normalizeFourthStatMode(result.fourthStatMode))
            if (typeof result.espnLeagueUrl === "string")
              setEspnLeagueUrl(result.espnLeagueUrl)
            if (result.espnConfig) setEspnConfig(result.espnConfig)
            if (result.selectedGameId) setSelectedGame(result.selectedGameId)
            if (result.delaySeconds) setLatencySeconds(result.delaySeconds)
            if (result.displayMode) {
              const mode = normalizeDisplayMode(result.displayMode)
              setDisplayMode(mode)
              if (mode !== result.displayMode) {
                chrome.storage.local.set({ displayMode: mode })
              }
            }
          }
        )

        chrome.storage.local.get(["devModeUnlocked"], (res) => {
          if (res?.devModeUnlocked) {
            setIsDevUnlocked(true)
          }
        })
      }

      if (chrome?.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ type: "GET_SIMULATION_STATUS" }, (res) => {
          if (res && typeof res.running === "boolean") {
            setIsSimulating(res.running)
          }
        })
      }
    } catch (err) {
      console.warn("Storage API not available", err)
    }
  }, [])

  const getActiveTabId = async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    })

    return tab?.id
  }

  const handleSelectGame = (gameId: string) => {
    setSelectedGame(gameId)
    if (chrome?.storage?.local)
      chrome.storage.local.set({ selectedGameId: gameId })
    if (chrome?.runtime?.sendMessage)
      chrome.runtime
        .sendMessage({ type: "CHANGE_GAME", gameId })
        .catch(() => {})
  }

  const handleSetLatency = () => {
    if (chrome?.runtime?.sendMessage) {
      chrome.runtime
        .sendMessage({ type: "SET_LATENCY", seconds: latencySeconds })
        .catch(() => {})
      setLatencySaved(true)
      setTimeout(() => setLatencySaved(false), 2000)
    }
  }

  const handleSetDisplayMode = (mode: DisplayMode) => {
    setDisplayMode(mode)
    if (chrome?.storage?.local) chrome.storage.local.set({ displayMode: mode })
    if (chrome?.runtime?.sendMessage)
      getActiveTabId()
        .then((tabId) =>
          chrome.runtime.sendMessage({ type: "SET_DISPLAY_MODE", mode, tabId })
        )
        .catch(() => {})
  }

  const handleSetFourthStatMode = (mode: FourthStatMode) => {
    setFourthStatMode(mode)
    setSetting("fourthStatMode", mode)
  }

  const handleEspnUrlChange = (url: string) => {
    setEspnLeagueUrl(url)
    const config = url.trim() ? parseEspnLeagueUrl(url) : null
    setEspnConfig(config)
    setSetting("espnLeagueUrl", url)
    setSetting("espnConfig", config)
  }

  const handlePrevMonth = () => {
    setCalendarDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
    )
  }

  const handleNextMonth = () => {
    setCalendarDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
    )
  }

  const calYear = calendarDate.getFullYear()
  const calMonth = calendarDate.getMonth()
  const monthName = calendarDate.toLocaleString("default", { month: "long" })
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate()
  const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay()

  const today = new Date()
  const isCurrentMonthThisMonth =
    today.getFullYear() === calYear && today.getMonth() === calMonth
  const todayDate = today.getDate()

  const weekDays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

  const modeButtons: { label: string; value: DisplayMode }[] = [
    { label: "Off", value: "off" },
    { label: "Statbug", value: "statbug" },
    { label: "Fantasy", value: "fantasy" },
    { label: "Both", value: "both" }
  ]

  const fourthStatButtons: { label: string; value: FourthStatMode }[] = [
    { label: "PF (Fouls)", value: "fouls" },
    { label: "FPTS", value: "fpts" }
  ]

  const handleHeaderClick = () => {
    setHeaderClickCount((prev) => {
      const nextCount = prev + 1
      if (nextCount >= 5) {
        const nextVal = !isDevUnlocked
        setIsDevUnlocked(nextVal)
        if (chrome?.storage?.local) {
          chrome.storage.local.set({ devModeUnlocked: nextVal })
        }
        return 0
      }
      return nextCount
    })
  }

  const handleToggleSimulation = async () => {
    if (isSimulating) {
      if (chrome?.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ type: "STOP_SIMULATION" }, () => {
          setIsSimulating(false)
        })
      }
    } else {
      const tabId = await getActiveTabId()
      // Keep fantasy/both so the mock sidebar shows immediately
      if (displayMode !== "fantasy" && displayMode !== "both") {
        setDisplayMode("statbug")
        if (chrome?.storage?.local) {
          chrome.storage.local.set({ displayMode: "statbug" })
        }
      }
      if (chrome?.runtime?.sendMessage) {
        chrome.runtime.sendMessage({ type: "START_SIMULATION", tabId }, () => {
          setIsSimulating(true)
        })
      }
    }
  }

  const showDevControls =
    process.env.NODE_ENV === "development" || isDevUnlocked

  return (
    <div
      style={{
        width: "320px",
        maxHeight: "580px",
        overflowY: "auto",
        backgroundColor: "#0f0f14",
        color: "white",
        fontFamily: "sans-serif",
        padding: "15px",
        boxSizing: "border-box"
      }}>
      {/* HEADER WITH 5-CLICK SECRET TRIGGER */}
      <div
        onClick={handleHeaderClick}
        title={showDevControls ? "Developer mode active" : undefined}
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "14px",
          cursor: "pointer",
          userSelect: "none"
        }}>
        <h1
          style={{
            margin: 0,
            fontSize: "18px",
            fontWeight: 900,
            color: "#fff",
            letterSpacing: "0.5px"
          }}>
          Statbug
        </h1>
        {showDevControls && (
          <span
            style={{
              fontSize: "10px",
              backgroundColor: "rgba(0, 255, 0, 0.15)",
              color: "#00ff00",
              border: "1px solid #00ff00",
              borderRadius: "4px",
              padding: "2px 6px",
              fontWeight: "bold"
            }}>
            DEV MODE
          </span>
        )}
      </div>

      {/* DEVELOPER SIMULATION CARD */}
      {showDevControls && (
        <div
          style={{
            backgroundColor: "#161b22",
            border: isSimulating ? "1.5px solid #00ff00" : "1px solid #30363d",
            padding: "12px",
            borderRadius: "8px",
            marginBottom: "16px",
            boxShadow: isSimulating ? "0 0 10px rgba(0,255,0,0.15)" : "none"
          }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "8px"
            }}>
            <h3
              style={{
                margin: 0,
                fontSize: "13px",
                color: "#00ff00",
                display: "flex",
                alignItems: "center",
                gap: "5px"
              }}>
              🧪 Game Simulator
            </h3>
            <span
              style={{
                fontSize: "10px",
                color: isSimulating ? "#00ff00" : "#888",
                fontWeight: "bold"
              }}>
              {isSimulating ? "● LIVE RUNNING" : "STOPPED"}
            </span>
          </div>

          <p
            style={{
              fontSize: "11px",
              color: "#aaa",
              margin: "0 0 10px 0",
              lineHeight: 1.3
            }}>
            Simulates a live 4th quarter (LAL @ BOS) with scoring flashes,
            rebounds, assists, steals, blocks, and foul warnings. In Fantasy or
            Both mode it also feeds the sidebar a mock roster.
          </p>

          <button
            onClick={handleToggleSimulation}
            style={{
              width: "100%",
              padding: "9px",
              fontSize: "12px",
              fontWeight: "bold",
              backgroundColor: isSimulating ? "#ff4757" : "#00ff00",
              color: isSimulating ? "white" : "black",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              transition: "all 0.2s"
            }}>
            {isSimulating
              ? "⏹ Stop Simulation"
              : "▶ Start Simulation (LAL @ BOS)"}
          </button>
        </div>
      )}

      {/* DISPLAY MODE TOGGLE */}
      <div
        style={{
          backgroundColor: "#1a1a24",
          padding: "12px",
          borderRadius: "8px",
          marginBottom: "16px",
          border: "1px solid #333"
        }}>
        <h3
          style={{ margin: "0 0 10px 0", fontSize: "14px", color: "#00ff00" }}>
          Display Mode
        </h3>
        <div style={{ display: "flex", gap: "6px" }}>
          {modeButtons.map(({ label, value }) => (
            <button
              key={value}
              onClick={() => handleSetDisplayMode(value)}
              style={{
                flex: 1,
                padding: "8px 4px",
                fontSize: "12px",
                fontWeight: "bold",
                backgroundColor: displayMode === value ? "#00ff00" : "#0f0f14",
                color: displayMode === value ? "black" : "#888",
                border:
                  displayMode === value
                    ? "2px solid #00ff00"
                    : "2px solid #333",
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.2s"
              }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 4TH STAT + ESPN LEAGUE */}
      <div
        style={{
          backgroundColor: "#1a1a24",
          padding: "12px",
          borderRadius: "8px",
          marginBottom: "16px",
          border: "1px solid #333"
        }}>
        <h3
          style={{ margin: "0 0 10px 0", fontSize: "14px", color: "#00ff00" }}>
          4th Stat Slot
        </h3>
        <div style={{ display: "flex", gap: "6px", marginBottom: "14px" }}>
          {fourthStatButtons.map(({ label, value }) => (
            <button
              key={value}
              onClick={() => handleSetFourthStatMode(value)}
              style={{
                flex: 1,
                padding: "8px 4px",
                fontSize: "12px",
                fontWeight: "bold",
                backgroundColor:
                  fourthStatMode === value ? "#00ff00" : "#0f0f14",
                color: fourthStatMode === value ? "black" : "#888",
                border:
                  fourthStatMode === value
                    ? "2px solid #00ff00"
                    : "2px solid #333",
                borderRadius: "6px",
                cursor: "pointer"
              }}>
              {label}
            </button>
          ))}
        </div>
        <h3 style={{ margin: "0 0 8px 0", fontSize: "14px", color: "#00ff00" }}>
          ESPN Fantasy Team
        </h3>
        <p style={{ fontSize: "11px", color: "#888", margin: "0 0 8px 0" }}>
          Adding your team URL lets Statbug use your existing ESPN login to
          read your roster. Your ESPN data is never sent to the developer.
        </p>
        <input
          type="text"
          value={espnLeagueUrl}
          placeholder="Paste your ESPN Fantasy team URL"
          onChange={(e) => handleEspnUrlChange(e.target.value)}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "6px",
            backgroundColor: "#0f0f14",
            color: "white",
            border: "1px solid #444",
            borderRadius: "4px",
            fontSize: "11px"
          }}
        />
        {espnLeagueUrl.trim() && (
          <div
            style={{
              marginTop: "6px",
              fontSize: "11px",
              color: espnConfig ? "#00ff00" : "#ff4757"
            }}>
            {espnConfig
              ? `✓ League ${espnConfig.leagueId} · Team ${espnConfig.teamId} · Season ${espnConfig.seasonId}`
              : "Invalid URL: needs leagueId, teamId and seasonId."}
          </div>
        )}
      </div>

      {/* LATENCY PANEL */}
      <div
        style={{
          backgroundColor: "#1a1a24",
          padding: "12px",
          borderRadius: "8px",
          marginBottom: "16px",
          border: "1px solid #333"
        }}>
        <h3 style={{ margin: "0 0 8px 0", fontSize: "14px", color: "#00ff00" }}>
          ⏱ TV Delay
        </h3>
        <p style={{ fontSize: "11px", color: "#888", margin: "0 0 10px 0" }}>
          How many seconds behind is your TV? Set to 0 for live.
        </p>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <input
            type="number"
            min={0}
            max={120}
            value={latencySeconds}
            onChange={(e) => setLatencySeconds(Number(e.target.value))}
            style={{
              width: "70px",
              padding: "6px",
              backgroundColor: "#0f0f14",
              color: "white",
              border: "1px solid #444",
              borderRadius: "4px",
              textAlign: "center",
              fontSize: "16px"
            }}
          />
          <span style={{ color: "#888", fontSize: "13px" }}>seconds</span>
          <button
            onClick={handleSetLatency}
            style={{
              flex: 1,
              padding: "6px",
              backgroundColor: latencySaved ? "#005500" : "#00ff00",
              color: latencySaved ? "#00ff00" : "black",
              border: "none",
              borderRadius: "4px",
              fontWeight: "bold",
              cursor: "pointer",
              transition: "all 0.3s"
            }}>
            {latencySaved ? "SAVED ✓" : "SET"}
          </button>
        </div>
      </div>

      {/* GAME LIST */}
      <h2
        style={{
          margin: "0 0 15px 0",
          fontSize: "18px",
          color: "white",
          borderBottom: "1px solid #333",
          paddingBottom: "10px"
        }}>
        Live Games
      </h2>
      {loading ? (
        <div style={{ textAlign: "center", color: "#888", marginTop: "20px" }}>
          Loading today's games...
        </div>
      ) : errorMsg ? (
        <div
          style={{ textAlign: "center", color: "#ff4757", marginTop: "20px" }}>
          {errorMsg}
        </div>
      ) : games.length === 0 ? (
        <div style={{ textAlign: "center", color: "#888", marginTop: "20px" }}>
          No games scheduled today.
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            maxHeight: "300px",
            overflowY: "auto"
          }}>
          {games.map((game) => {
            const isSelected = selectedGame === game.gameId
            return (
              <button
                key={game.gameId}
                onClick={() => handleSelectGame(game.gameId)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px",
                  backgroundColor: isSelected
                    ? "rgba(0, 255, 0, 0.1)"
                    : "#1a1a24",
                  border: isSelected
                    ? "2px solid #00ff00"
                    : "2px solid transparent",
                  borderRadius: "8px",
                  color: "white",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}>
                <div
                  style={{
                    display: "flex",
                    gap: "15px",
                    alignItems: "center"
                  }}>
                  <span style={{ fontWeight: "bold", fontSize: "16px" }}>
                    {game.awayTeam.teamTricode}
                  </span>
                  <span style={{ color: "#666", fontSize: "12px" }}>@</span>
                  <span style={{ fontWeight: "bold", fontSize: "16px" }}>
                    {game.homeTeam.teamTricode}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: isSelected ? "#00ff00" : "#888",
                    fontWeight: "bold"
                  }}>
                  {game.gameStatus === 1
                    ? "PRE"
                    : game.gameStatus === 2
                      ? "LIVE"
                      : "FINAL"}
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* SCHEDULE CALENDAR SECTION */}
      <div
        style={{
          marginTop: "20px",
          borderTop: "1px solid #333",
          paddingTop: "15px"
        }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "12px"
          }}>
          <h2
            style={{
              margin: 0,
              fontSize: "16px",
              color: "white"
            }}>
            Schedule
          </h2>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px"
            }}>
            <button
              onClick={handlePrevMonth}
              title="Previous Month"
              style={{
                backgroundColor: "#1a1a24",
                color: "white",
                border: "1px solid #333",
                borderRadius: "4px",
                padding: "4px 8px",
                cursor: "pointer",
                fontSize: "12px"
              }}>
              ◀
            </button>
            <span
              style={{
                fontWeight: "bold",
                fontSize: "13px",
                color: "#00ff00",
                minWidth: "110px",
                textAlign: "center"
              }}>
              {monthName} {calYear}
            </span>
            <button
              onClick={handleNextMonth}
              title="Next Month"
              style={{
                backgroundColor: "#1a1a24",
                color: "white",
                border: "1px solid #333",
                borderRadius: "4px",
                padding: "4px 8px",
                cursor: "pointer",
                fontSize: "12px"
              }}>
              ▶
            </button>
          </div>
        </div>

        {calendarLoading ? (
          <div
            style={{
              textAlign: "center",
              color: "#888",
              padding: "20px 0",
              fontSize: "12px"
            }}>
            Loading calendar schedule...
          </div>
        ) : (
          <div>
            {/* Weekday headers */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: "3px",
                textAlign: "center",
                fontSize: "10px",
                fontWeight: "bold",
                color: "#888",
                marginBottom: "6px"
              }}>
              {weekDays.map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            {/* Days Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                gap: "3px"
              }}>
              {/* Blank cells before day 1 */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`blank-${i}`} style={{ height: "42px" }} />
              ))}

              {/* Day cells */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1
                const dateKey = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`
                const count = gameCounts[dateKey] || 0
                const isToday = isCurrentMonthThisMonth && todayDate === dayNum

                return (
                  <div
                    key={dateKey}
                    style={{
                      height: "42px",
                      backgroundColor: isToday
                        ? "#1b2e1f"
                        : count > 0
                          ? "#142318"
                          : "#14141c",
                      border: isToday
                        ? "1.5px solid #00ff00"
                        : count > 0
                          ? "1px solid #23482d"
                          : "1px solid #252533",
                      borderRadius: "4px",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "2px",
                      boxSizing: "border-box"
                    }}>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: isToday ? "bold" : "normal",
                        color: isToday
                          ? "#00ff00"
                          : count > 0
                            ? "#fff"
                            : "#666",
                        lineHeight: 1
                      }}>
                      {dayNum}
                    </span>
                    {count > 0 ? (
                      <span
                        style={{
                          fontSize: "7.5px",
                          color: "#00ff00",
                          fontWeight: "bold",
                          lineHeight: 1.1,
                          marginTop: "3px",
                          textAlign: "center",
                          whiteSpace: "nowrap"
                        }}>
                        {count === 1 ? "1 game" : `${count} games`}
                      </span>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
