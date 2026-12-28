import { useEffect, useRef, useState } from "react"

import type { StreakEffect } from "~nba/streaks"

import { runEveryFrame } from "./frame-loop"
import { drawEffect, pixelRatio } from "./renderer"
import { burstStrength, easeStrength, FADE_OUT_MS } from "./timing"

const ICICLE_HEIGHT = 10

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false

type Spark = {
  x: number
  drift: number
  speed: number
  delay: number
  life: number
  size: number
  phase: number
}

const createSparks = (count: number): Spark[] =>
  Array.from({ length: count }, () => ({
    x: Math.random(),
    drift: (Math.random() - 0.5) * 30,
    speed: 35 + Math.random() * 95,
    delay: Math.random() * 0.9,
    life: 0.7 + Math.random() * 1.1,
    size: 0.7 + Math.random() * 1.7,
    phase: Math.random() * 6
  }))

// Embers rise and snow falls, over whatever is already on the canvas
const drawSparks = (
  canvas: HTMLCanvasElement,
  sparks: Spark[],
  ageSeconds: number,
  isFire: boolean
) => {
  const context = canvas.getContext("2d")
  if (!context) return
  const { clientWidth: width, clientHeight: height } = canvas
  const ratio = pixelRatio()
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  for (const s of sparks) {
    const t = (ageSeconds - s.delay) / s.life
    if (t < 0 || t > 1) continue
    const alpha = (1 - t) * Math.min(1, t * 8)
    const x = s.x * width + s.drift * t + Math.sin(t * 6 + s.phase) * 5
    const y = isFire
      ? height - s.speed * t * s.life
      : height * (0.05 + t * 0.95)
    context.fillStyle = isFire
      ? `rgba(255,${Math.round(230 - 60 * t)},${Math.round(90 * (1 - t))},${alpha})`
      : `rgba(225,245,255,${alpha})`
    context.beginPath()
    context.arc(x, y, s.size, 0, 7)
    context.fill()
  }
  context.setTransform(1, 0, 0, 1, 0, 0)
}

const fill = {
  position: "absolute",
  left: 0,
  width: "100%",
  pointerEvents: "none"
} as const

type Props = {
  streak: StreakEffect | null | undefined
  // When the latest milestone was reached (ms), if there was one
  milestoneAt: number | undefined
  variant: "team" | "player"
}

/**
 * Fire or frost for a card or a team's tab. The parent must be positioned and
 * have `isolation: isolate`, so the calm layers sit between its background and
 * its text.
 */
export const StreakEffects = (props: Props) => {
  const { streak } = props
  // Keeps the last streak while it fades out
  const [shown, setShown] = useState(streak)

  useEffect(() => {
    if (streak) {
      setShown(streak)
      return
    }
    const timer = setTimeout(() => setShown(null), FADE_OUT_MS)
    return () => clearTimeout(timer)
  }, [streak])

  const visible = streak ?? shown
  if (!visible) return null
  // A new key restarts the layers when hot turns to cold
  return (
    <Layers
      key={visible.kind}
      {...props}
      isFire={visible.kind === "hot"}
      target={!streak ? 0 : streak.level > 0 ? 1 : 0.45}
    />
  )
}

const Layers = ({
  isFire,
  target,
  milestoneAt,
  variant
}: Props & { isFire: boolean; target: number }) => {
  const isTeam = variant === "team"
  const tintRef = useRef<HTMLDivElement>(null)
  const calmRef = useRef<HTMLCanvasElement>(null)
  const burstRef = useRef<HTMLCanvasElement>(null)
  // The frame loop outlives a render, so it reads the latest values from here
  const latest = useRef({ target, milestoneAt })
  latest.current = { target, milestoneAt }

  useEffect(() => {
    const reduced = prefersReducedMotion()
    const seed = Math.random() * 7
    const startedAt = Date.now()
    let strength = 0
    let burstDrawn = false
    let sparks: Spark[] = []
    let sparksFor: number | undefined
    let drawnStill = ""

    return runEveryFrame((now, elapsedMs) => {
      const tint = tintRef.current
      const calm = calmRef.current
      const burst = burstRef.current
      if (!tint || !calm || !burst) return
      const { target, milestoneAt } = latest.current
      const age = milestoneAt === undefined ? -1 : now - milestoneAt
      const big = reduced ? 0 : burstStrength(age)
      strength = easeStrength(strength, target, elapsedMs)

      if (reduced) {
        // A still picture: only redraw when it would look different
        const still = `${strength} ${calm.clientWidth} ${calm.clientHeight}`
        if (still === drawnStill) return
        drawnStill = still
      }

      const time = reduced ? 3 : (now - startedAt) / 1000
      tint.style.opacity = String(strength)
      tint.style.background = isFire
        ? `linear-gradient(rgba(20,4,0,0.12), rgba(255,90,0,${0.12 + 0.14 * big}))`
        : `linear-gradient(rgba(150,210,245,${0.1 + 0.12 * big}), rgba(60,120,170,0.16))`

      drawEffect(calm, {
        isFire,
        time,
        seed,
        strength:
          strength * (isFire ? (isTeam ? 0.65 : 0.5) : isTeam ? 0.62 : 0.55),
        spread: big * (isTeam ? 0.2 : 0.28),
        icicles: isTeam ? ICICLE_HEIGHT : 0
      })

      if (big === 0) {
        if (burstDrawn) drawEffect(burst, { isFire, time, seed, strength: 0 })
        burstDrawn = false
        return
      }
      if (sparksFor !== milestoneAt) {
        sparks = createSparks(isTeam ? 30 : 12)
        sparksFor = milestoneAt
      }
      burstDrawn = true
      burst.style.height = `${(isTeam ? 58 : 46) * (0.35 + 0.65 * big)}px`
      drawEffect(burst, {
        isFire,
        time,
        seed: seed + 2,
        strength: isFire ? big * (isTeam ? 0.7 : 0.5) : 0
      })
      drawSparks(burst, sparks, age / 1000, isFire)
    })
  }, [isFire, isTeam])

  return (
    <>
      <div
        ref={tintRef}
        style={{ ...fill, inset: 0, zIndex: -1, opacity: 0 }}
      />
      <canvas
        ref={calmRef}
        data-streak={isFire ? "hot" : "cold"}
        style={
          isFire
            ? {
                ...fill,
                bottom: 0,
                height: isTeam ? "100%" : "50%",
                zIndex: -1
              }
            : {
                ...fill,
                top: 0,
                height: isTeam ? `calc(100% + ${ICICLE_HEIGHT}px)` : "100%",
                zIndex: isTeam ? -1 : 2
              }
        }
      />
      <canvas
        ref={burstRef}
        style={{ ...fill, bottom: 0, height: 0, zIndex: 3 }}
      />
    </>
  )
}
