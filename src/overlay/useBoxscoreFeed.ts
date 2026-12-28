import { useEffect, useRef, useState } from "react"

import { getNewMilestones } from "~nba/streaks"
import {
  normalizeDisplayMode,
  normalizeFourthStatMode,
  normalizeStreakEffects
} from "~shared/settings"
import type { DisplayMode, FourthStatMode } from "~shared/types"

import { detectStatChanges } from "./stat-events"
import type { SlotStat } from "./stat-events"

// Which stat is currently being highlighted on a player, and what type of event triggered it
type StatEvent = {
  playerId: string
  stat: SlotStat
  expiresAt: number
}

/**
 * Everything the top bar receives: the latest boxscore, the display settings,
 * and which stats are currently flashing.
 */
export const useBoxscoreFeed = () => {
  const [data, setData] = useState<any>(null)
  const [displayMode, setDisplayMode] = useState<DisplayMode>("statbug")
  const [fourthStatMode, setFourthStatMode] = useState<FourthStatMode>("fouls")
  // Ref mirror so the long-lived message handler always sees the current mode
  const fourthStatModeRef = useRef<FourthStatMode>("fouls")
  // Scoring animation — which player and team just scored
  const [scoringPlayerId, setScoringPlayerId] = useState<string | null>(null)
  const [, setScoringTricode] = useState<string | null>(null)

  // Stat event animation — tracks the most recent non-scoring stat event per player
  // Key is playerId, value is the active event
  const [statEvents, setStatEvents] = useState<Map<string, StatEvent>>(
    new Map()
  )

  // Rebound/assist flash — brief positive animation
  const [rebFlashId, setRebFlashId] = useState<string | null>(null)
  const [astFlashId, setAstFlashId] = useState<string | null>(null)

  const [streakEffects, setStreakEffects] = useState(true)
  // When each team ("away", "home") or player last reached a streak milestone
  const [milestones, setMilestones] = useState<Record<string, number>>({})

  // Set while the first data is held back by the TV delay
  const [waitingDelayMs, setWaitingDelayMs] = useState<number | null>(null)

  const prevDataRef = useRef<any>(null)
  // Timers for stat events so we can reset them on repeat events
  const statEventTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  )

  // One timer per flash type, so a new flash replaces the previous one's timer
  const flashTimers = useRef<
    Partial<Record<"score" | "reb" | "ast", ReturnType<typeof setTimeout>>>
  >({})

  const clearFlashAfter = (
    type: "score" | "reb" | "ast",
    ms: number,
    clear: () => void
  ) => {
    clearTimeout(flashTimers.current[type])
    flashTimers.current[type] = setTimeout(clear, ms)
  }

  const clearFlashTimers = () => {
    statEventTimers.current.forEach((t) => clearTimeout(t))
    statEventTimers.current.clear()
    Object.values(flashTimers.current).forEach((t) => clearTimeout(t))
    flashTimers.current = {}
  }

  // Simulator stopped: hide the bar until real data arrives
  const reset = () => {
    clearFlashTimers()
    setStatEvents(new Map())
    setScoringPlayerId(null)
    setScoringTricode(null)
    setRebFlashId(null)
    setAstFlashId(null)
    setMilestones({})
    prevDataRef.current = null
    setWaitingDelayMs(null)
    setData(null)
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
    try {
      chrome.storage.local.get(
        ["displayMode", "fourthStatMode", "streakEffects"],
        (result) => {
          setStreakEffects(normalizeStreakEffects(result.streakEffects))
          applyFourthStatMode(result.fourthStatMode)
          if (result.displayMode) {
            const mode = normalizeDisplayMode(result.displayMode)
            setDisplayMode(mode)
            if (mode !== result.displayMode)
              chrome.storage.local.set({ displayMode: mode })
          }
        }
      )
    } catch (e) {}

    // Live-update the settings when changed in the popup
    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === "local" && changes.fourthStatMode) {
        applyFourthStatMode(changes.fourthStatMode.newValue)
      }
      if (area === "local" && changes.streakEffects) {
        setStreakEffects(normalizeStreakEffects(changes.streakEffects.newValue))
      }
    }
    chrome.storage.onChanged.addListener(handleStorageChange)

    const handleMessage = (msg: any) => {
      if (msg.type === "SET_DISPLAY_MODE") {
        setDisplayMode(normalizeDisplayMode(msg.mode))
        return
      }
      if (msg.type === "RESET_BOXSCORE") {
        reset()
        return
      }
      if (msg.type === "WAITING_BOXSCORE") {
        // Keep what is showing if it is already behind the viewer's TV, such
        // as after a worker restart. Otherwise it would be a spoiler.
        const shownAt = prevDataRef.current?.fetchedAt
        if (shownAt && Date.now() - shownAt >= msg.delayMs) return
        if (prevDataRef.current) reset()
        setWaitingDelayMs(msg.delayMs)
        return
      }
      if (msg.type !== "UPDATE_BOXSCORE") return

      // The background re-sends the current snapshot every second; only the
      // first copy is new data
      if (msg.fetchedAt && prevDataRef.current?.fetchedAt === msg.fetchedAt)
        return

      const prev = prevDataRef.current

      if (prev) {
        for (const change of [
          ...detectStatChanges(
            msg.awayTeam,
            prev.awayTeam,
            fourthStatModeRef.current
          ),
          ...detectStatChanges(
            msg.homeTeam,
            prev.homeTeam,
            fourthStatModeRef.current
          )
        ]) {
          if (change.type === "score") {
            // Scoring animation
            setScoringTricode(change.tricode)
            setScoringPlayerId(change.playerId)
            clearFlashAfter("score", 2000, () => {
              setScoringPlayerId(null)
              setScoringTricode(null)
            })
          } else if (change.type === "reb") {
            // Rebound flash — brief purple
            setRebFlashId(change.playerId)
            clearFlashAfter("reb", 1500, () => setRebFlashId(null))
          } else if (change.type === "ast") {
            // Assist flash — brief teal
            setAstFlashId(change.playerId)
            clearFlashAfter("ast", 1500, () => setAstFlashId(null))
          } else {
            // Rotates into the 4th stat slot for 10s
            triggerStatEvent(change.playerId, change.stat)
          }
        }
      }

      // Streaks that were already going when the game was opened are not news
      const isSameGame =
        prev?.awayTeam.tricode === msg.awayTeam.tricode &&
        prev?.homeTeam.tricode === msg.homeTeam.tricode
      if (!isSameGame) setMilestones({})
      else if (msg.streaks && prev.streaks) {
        const reached = getNewMilestones(msg.streaks, prev.streaks)
        const now = Date.now()
        if (reached.length > 0)
          setMilestones((old) => ({
            ...old,
            ...Object.fromEntries(reached.map((key) => [key, now]))
          }))
      }

      prevDataRef.current = msg
      setWaitingDelayMs(null)
      setData(msg)
    }

    chrome.runtime.onMessage.addListener(handleMessage)

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage)
      chrome.storage.onChanged.removeListener(handleStorageChange)
      clearFlashTimers()
    }
  }, [])

  return {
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
  }
}
