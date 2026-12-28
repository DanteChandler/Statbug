import { useEffect, useState } from "react"

import {
  normalizeDisplayMode,
  normalizeFourthStatMode,
  parseEspnLeagueUrl,
  setSetting
} from "~shared/settings"
import type { DisplayMode, EspnConfig, FourthStatMode } from "~shared/types"

import { DisplayModePicker } from "./components/DisplayModePicker"
import { FantasySettings } from "./components/FantasySettings"
import { GameList } from "./components/GameList"
import { ScheduleCalendar } from "./components/ScheduleCalendar"
import { SimulatorCard } from "./components/SimulatorCard"
import { TvDelay } from "./components/TvDelay"
import { fetchLeagueScheduleJsonDirectly, fetchScheduleJson } from "./schedule"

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

      {showDevControls && (
        <SimulatorCard
          running={isSimulating}
          onToggle={handleToggleSimulation}
        />
      )}

      <DisplayModePicker mode={displayMode} onChange={handleSetDisplayMode} />

      <FantasySettings
        fourthStatMode={fourthStatMode}
        espnLeagueUrl={espnLeagueUrl}
        espnConfig={espnConfig}
        onFourthStatChange={handleSetFourthStatMode}
        onLeagueUrlChange={handleEspnUrlChange}
      />

      <TvDelay
        seconds={latencySeconds}
        saved={latencySaved}
        onChange={setLatencySeconds}
        onSave={handleSetLatency}
      />

      <GameList
        games={games}
        loading={loading}
        errorMsg={errorMsg}
        selectedGame={selectedGame}
        onSelect={handleSelectGame}
      />

      <ScheduleCalendar gameCounts={gameCounts} loading={calendarLoading} />
    </div>
  )
}
