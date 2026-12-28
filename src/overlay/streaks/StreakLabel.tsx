import { useEffect, useState } from "react"
import type { CSSProperties } from "react"

import type { StreakEffect } from "~nba/streaks"
import { SCOREBOARD_FONT } from "~shared/theme"

import { LABEL_FADE_MS, LABEL_MS } from "./timing"

// "10-0 run", shown for 4 seconds at each milestone
export const StreakLabel = ({
  streak,
  milestoneAt,
  isCompact,
  style
}: {
  streak: StreakEffect | null | undefined
  milestoneAt: number | undefined
  isCompact: boolean
  style?: CSSProperties
}) => {
  const [, redraw] = useState(0)
  const age = milestoneAt === undefined ? Infinity : Date.now() - milestoneAt

  // Redraw when the fade starts and when it ends
  useEffect(() => {
    if (milestoneAt === undefined) return
    const timers = [LABEL_MS, LABEL_MS + LABEL_FADE_MS]
      .map((at) => milestoneAt + at - Date.now())
      .filter((wait) => wait > 0)
      .map((wait) => setTimeout(() => redraw((n) => n + 1), wait))
    return () => timers.forEach(clearTimeout)
  }, [milestoneAt])

  if (!streak?.label || age >= LABEL_MS + LABEL_FADE_MS) return null

  const isHot = streak.kind === "hot"
  return (
    <span
      key={milestoneAt}
      style={{
        fontFamily: SCOREBOARD_FONT,
        fontStretch: "87.5%",
        letterSpacing: "0.2px",
        fontWeight: 700,
        lineHeight: 1,
        whiteSpace: "nowrap",
        color: "white",
        backgroundColor: isHot ? "#7a1c00" : "#0e3a56",
        boxShadow: `0 0 0 1px ${isHot ? "#ff9a3c" : "#a9ddf7"}`,
        borderRadius: "3px",
        pointerEvents: "none",
        zIndex: 4,
        opacity: age >= LABEL_MS ? 0 : 1,
        transition: `opacity ${LABEL_FADE_MS}ms`,
        animation: "streakLabelPop 0.9s cubic-bezier(0.2, 0.8, 0.2, 1)",
        ...style
      }}>
      {isCompact ? streak.shortLabel : streak.label}
    </span>
  )
}
