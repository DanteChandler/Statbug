import { useEffect, useRef, useState } from "react"

import { normalizeDisplayMode, normalizeFourthStatMode } from "~shared/settings"
import type { DisplayMode, FourthStatMode } from "~shared/types"

import { clockToSeconds } from "./clock"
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
  // Whole seconds left in the period, counted down between polls
  const [clockSeconds, setClockSeconds] = useState(0)

  // Stat event animation — tracks the most recent non-scoring stat event per player
  // Key is playerId, value is the active event
  const [statEvents, setStatEvents] = useState<Map<string, StatEvent>>(
    new Map()
  )

  // Rebound/assist flash — brief positive animation
  const [rebFlashId, setRebFlashId] = useState<string | null>(null)
  const [astFlashId, setAstFlashId] = useState<string | null>(null)

  const prevDataRef = useRef<any>(null)
  const clockAnchorRef = useRef<{
    seconds: number
    receivedAt: number
    running: boolean
    lastClockStr: string
  } | null>(null)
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
    prevDataRef.current = null
    clockAnchorRef.current = null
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

    const handleMessage = (msg: any) => {
      if (msg.type === "SET_DISPLAY_MODE") {
        setDisplayMode(normalizeDisplayMode(msg.mode))
        return
      }
      if (msg.type === "RESET_BOXSCORE") {
        reset()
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
      setClockSeconds(Math.ceil(clockAnchorRef.current.seconds))

      prevDataRef.current = msg
      setData(msg)
    }

    chrome.runtime.onMessage.addListener(handleMessage)

    const ticker = setInterval(() => {
      const anchor = clockAnchorRef.current
      if (!anchor || !anchor.running) return
      const elapsed = (Date.now() - anchor.receivedAt) / 1000
      // Stop at 0:01: only NBA.com's own clock can end the period
      const current = Math.max(1, Math.ceil(anchor.seconds - elapsed))
      setClockSeconds(current)
      if (current <= 1) clockAnchorRef.current = { ...anchor, running: false }
    }, 250)

    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage)
      chrome.storage.onChanged.removeListener(handleStorageChange)
      clearInterval(ticker)
      clearFlashTimers()
    }
  }, [])

  return {
    data,
    clockSeconds,
    displayMode,
    fourthStatMode,
    statEvents,
    scoringPlayerId,
    rebFlashId,
    astFlashId
  }
}
