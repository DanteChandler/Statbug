import { useEffect, useState } from "react"

import { normalizeDelaySeconds } from "~shared/delay"
import { getOverlayProblem } from "~shared/overlay-support"
import type { OverlayProblem } from "~shared/overlay-support"
import {
  normalizeDisplayMode,
  normalizeFourthStatMode,
  normalizeStreakEffects,
  parseEspnLeagueUrl,
  setSetting
} from "~shared/settings"
import type {
  DisplayMode,
  EspnConfig,
  FourthStatMode,
  LeagueSchedule
} from "~shared/types"

import { DisplayModePicker } from "./components/DisplayModePicker"
import { FantasySettings } from "./components/FantasySettings"
import { GameList } from "./components/GameList"
import { ScheduleCalendar } from "./components/ScheduleCalendar"
import { Scoreboard } from "./components/Scoreboard"
import { SimulatorCard } from "./components/SimulatorCard"
import { StreakSetting } from "./components/StreakSetting"
import { TvDelay } from "./components/TvDelay"
import { holdBackFinals, recordFinals } from "./game-status"
import type { FinalSeenAt } from "./game-status"
import { fetchLeagueScheduleJsonDirectly, fetchScheduleJson } from "./schedule"

import "./style.css"

type Tab = "games" | "fantasy" | "schedule"

const tabs: { label: string; value: Tab }[] = [
  { label: "Games", value: "games" },
  { label: "Fantasy", value: "fantasy" },
  { label: "Schedule", value: "schedule" }
]

const overlayProblems: Record<OverlayProblem, string> = {
  refresh: "Refresh this page, then open Statbug again.",
  unsupported:
    "Statbug can't run on this page. Open the site you're watching on and try there."
}

export default function GameSelectorPopup() {
  // --- State Management ---
  const [tab, setTab] = useState<Tab>("games")
  const [games, setGames] = useState<any[]>([])
  const [selectedGame, setSelectedGame] = useState<string>("")
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string>("")
  const [latencySeconds, setLatencySeconds] = useState<number>(0)
  const [latencySaved, setLatencySaved] = useState(false)
  const [displayMode, setDisplayMode] = useState<DisplayMode>("off")
  // Why the overlay couldn't be turned on in this tab
  const [problem, setProblem] = useState<OverlayProblem | null>(null)
  const [finalSeenAt, setFinalSeenAt] = useState<FinalSeenAt>({})
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [fourthStatMode, setFourthStatMode] = useState<FourthStatMode>("fouls")
  const [streakEffects, setStreakEffects] = useState(true)
  const [espnLeagueUrl, setEspnLeagueUrl] = useState("")
  const [espnConfig, setEspnConfig] = useState<EspnConfig | null>(null)
  const [leagueSchedule, setLeagueSchedule] = useState<LeagueSchedule>({})
  const [calendarLoading, setCalendarLoading] = useState(true)
  const [calendarFailed, setCalendarFailed] = useState(false)
  const [isDevUnlocked, setIsDevUnlocked] = useState(false)
  const [isSimulating, setIsSimulating] = useState(false)
  const [headerClickCount, setHeaderClickCount] = useState(0)

  useEffect(() => {
    const loadSchedule = (data: any) => {
      const loaded: any[] = data.scoreboard?.games || []
      chrome.storage.local.get(["finalSeenAt"], (result) => {
        const now = Date.now()
        const seenAt = recordFinals(loaded, result.finalSeenAt ?? {}, now)
        chrome.storage.local.set({ finalSeenAt: seenAt })
        setFinalSeenAt(seenAt)
        setNowMs(now)
        setGames(loaded)
        setLoading(false)
      })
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
          ["leagueSchedule", "leagueScheduleFetchedAt"],
          (result) => {
            const hasValidCache =
              Object.keys(result.leagueSchedule ?? {}).length > 0 &&
              result.leagueScheduleFetchedAt &&
              Date.now() - result.leagueScheduleFetchedAt < CACHE_TTL_MS

            if (hasValidCache) {
              setLeagueSchedule(result.leagueSchedule)
              setCalendarLoading(false)
              return
            }

            chrome.runtime.sendMessage(
              { type: "FETCH_LEAGUE_SCHEDULE" },
              (response) => {
                if (chrome.runtime.lastError || !response?.success) {
                  fetchLeagueScheduleJsonDirectly()
                    .then((schedule) => {
                      setLeagueSchedule(schedule)
                      setCalendarLoading(false)
                    })
                    .catch((err) => {
                      console.error("League schedule fetch failed:", err)
                      setCalendarFailed(true)
                      setCalendarLoading(false)
                    })
                } else {
                  setLeagueSchedule(response.schedule)
                  setCalendarLoading(false)
                }
              }
            )
          }
        )
      } else {
        fetchLeagueScheduleJsonDirectly()
          .then((schedule) => {
            setLeagueSchedule(schedule)
            setCalendarLoading(false)
          })
          .catch((err) => {
            console.error("League schedule fetch failed:", err)
            setCalendarFailed(true)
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
            "fourthStatMode",
            "streakEffects",
            "espnLeagueUrl",
            "espnConfig"
          ],
          (result) => {
            setStreakEffects(normalizeStreakEffects(result.streakEffects))
            if (result.fourthStatMode)
              setFourthStatMode(normalizeFourthStatMode(result.fourthStatMode))
            if (typeof result.espnLeagueUrl === "string")
              setEspnLeagueUrl(result.espnLeagueUrl)
            if (result.espnConfig) setEspnConfig(result.espnConfig)
            if (result.selectedGameId) setSelectedGame(result.selectedGameId)
            setLatencySeconds(normalizeDelaySeconds(result.delaySeconds))
          }
        )

        // The overlay is on in one tab only. Anywhere else, show Off.
        getActiveTabId()
          .then((tabId) =>
            chrome.runtime.sendMessage(
              { type: "GET_DISPLAY_MODE", tabId },
              (res) => {
                if (chrome.runtime.lastError || !res) return
                setDisplayMode(normalizeDisplayMode(res.mode))
              }
            )
          )
          .catch(() => {})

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

  const shownGames = holdBackFinals(
    games,
    finalSeenAt,
    latencySeconds * 1000,
    nowMs
  )
  const isHoldingBack = shownGames.some((game, i) => game !== games[i])

  // Show a held back final score once the delay has passed
  useEffect(() => {
    if (!isHoldingBack) return
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [isHoldingBack])

  const getActiveTab = async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true
    })

    return tab
  }

  const getActiveTabId = async () => (await getActiveTab())?.id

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
    const seconds = normalizeDelaySeconds(latencySeconds)
    if (chrome?.runtime?.sendMessage) {
      chrome.runtime
        .sendMessage({ type: "SET_LATENCY", seconds })
        .catch(() => {})
      setLatencySeconds(seconds)
      setLatencySaved(true)
      setTimeout(() => setLatencySaved(false), 2000)
    }
  }

  // Says why if the overlay can't be turned on in this tab
  const checkTab = async () => {
    const found = await getOverlayProblem(await getActiveTab())
    setProblem(found)
    return !found
  }

  const handleSetDisplayMode = async (mode: DisplayMode) => {
    // Already off here. Sending it would turn off the overlay in another tab.
    if (mode === "off" && displayMode === "off") return
    if (mode !== "off" && !(await checkTab())) return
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

  const handleSetStreakEffects = (enabled: boolean) => {
    setStreakEffects(enabled)
    setSetting("streakEffects", enabled)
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
      if (!(await checkTab())) return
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

  const needsEspnTeam =
    (displayMode === "fantasy" || displayMode === "both") && !espnConfig

  return (
    <div className="popup">
      <Scoreboard
        game={shownGames.find((game) => game.gameId === selectedGame)}
        hideLiveScores={latencySeconds > 0}
        title={
          // 5 clicks toggle developer mode
          <div className="title" onClick={handleHeaderClick}>
            <h1>Statbug</h1>
            {showDevControls && <span>Developer mode</span>}
          </div>
        }
      />
      <div className="controls">
        <DisplayModePicker mode={displayMode} onChange={handleSetDisplayMode} />
        {problem && (
          <p className="problem" role="status">
            {overlayProblems[problem]}
          </p>
        )}
        {showDevControls && (
          <SimulatorCard
            running={isSimulating}
            onToggle={handleToggleSimulation}
          />
        )}
      </div>

      <div className="tabs" role="tablist">
        {tabs.map(({ label, value }) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}>
            {label}
          </button>
        ))}
      </div>

      <div className="panel" role="tabpanel" key={tab}>
        {tab === "games" && (
          <>
            {needsEspnTeam && (
              <button
                className="button notice"
                onClick={() => setTab("fantasy")}>
                Add your ESPN team to use the fantasy sidebar
              </button>
            )}
            <GameList
              games={shownGames}
              loading={loading}
              errorMsg={errorMsg}
              selectedGame={selectedGame}
              hideLiveScores={latencySeconds > 0}
              onSelect={handleSelectGame}
            />
          </>
        )}
        {tab === "fantasy" && (
          <FantasySettings
            fourthStatMode={fourthStatMode}
            espnLeagueUrl={espnLeagueUrl}
            espnConfig={espnConfig}
            onFourthStatChange={handleSetFourthStatMode}
            onLeagueUrlChange={handleEspnUrlChange}
          />
        )}
        {tab === "schedule" && (
          <ScheduleCalendar
            schedule={leagueSchedule}
            loading={calendarLoading}
            failed={calendarFailed}
          />
        )}
      </div>

      {tab === "games" && (
        <>
          <StreakSetting
            enabled={streakEffects}
            onChange={handleSetStreakEffects}
          />
          <TvDelay
            seconds={latencySeconds}
            saved={latencySaved}
            onChange={setLatencySeconds}
            onSave={handleSetLatency}
          />
        </>
      )}
    </div>
  )
}
