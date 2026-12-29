// The simulator's script: starting stats, what each step changes, and the
// messages built from that state. No timers or chrome.* here.

import { formatLive, formatTipoff } from "~fantasy/matcher"
import { calculateEspnFantasyPoints } from "~fantasy/scoring"
import { parseIsoClockSeconds } from "~nba/format"
import { getStreaks } from "~nba/streaks"
import type { FantasyPlayer, FantasySnapshot } from "~shared/types"

export interface SimPlayer {
  id: string
  name: string
  number: string
  position: string
  pts: number
  reb: number
  ast: number
  fouls: number
  min: string
  fgm: number
  fga: number
  tpm: number
  tpa: number
  ftm: number
  fta: number
  oreb: number
  stl: number
  blk: number
  tov: number
  plusMinus: number
}

const createInitialLalPlayers = (): SimPlayer[] => [
  {
    id: "2544",
    name: "L. James",
    number: "23",
    position: "F",
    pts: 28,
    reb: 8,
    ast: 7,
    fouls: 2,
    min: "34",
    fgm: 10,
    fga: 19,
    tpm: 2,
    tpa: 6,
    ftm: 6,
    fta: 7,
    oreb: 1,
    stl: 1,
    blk: 1,
    tov: 3,
    plusMinus: 4
  },
  {
    id: "203076",
    name: "A. Davis",
    number: "3",
    position: "C",
    pts: 24,
    reb: 12,
    ast: 2,
    fouls: 3,
    min: "35",
    fgm: 9,
    fga: 17,
    tpm: 0,
    tpa: 1,
    ftm: 6,
    fta: 8,
    oreb: 4,
    stl: 1,
    blk: 2,
    tov: 1,
    plusMinus: 2
  },
  {
    id: "1630559",
    name: "A. Reaves",
    number: "15",
    position: "G",
    pts: 16,
    reb: 4,
    ast: 5,
    fouls: 1,
    min: "31",
    fgm: 5,
    fga: 11,
    tpm: 2,
    tpa: 5,
    ftm: 4,
    fta: 4,
    oreb: 0,
    stl: 0,
    blk: 0,
    tov: 2,
    plusMinus: -1
  },
  {
    id: "1626156",
    name: "D. Russell",
    number: "1",
    position: "G",
    pts: 14,
    reb: 2,
    ast: 6,
    fouls: 2,
    min: "28",
    fgm: 5,
    fga: 12,
    tpm: 3,
    tpa: 7,
    ftm: 1,
    fta: 2,
    oreb: 0,
    stl: 1,
    blk: 0,
    tov: 3,
    plusMinus: 1
  },
  {
    id: "1629060",
    name: "R. Hachimura",
    number: "28",
    position: "F",
    pts: 10,
    reb: 5,
    ast: 1,
    fouls: 2,
    min: "26",
    fgm: 4,
    fga: 8,
    tpm: 2,
    tpa: 4,
    ftm: 0,
    fta: 0,
    oreb: 1,
    stl: 0,
    blk: 0,
    tov: 1,
    plusMinus: -3
  }
]

const createInitialBosPlayers = (): SimPlayer[] => [
  {
    id: "1628369",
    name: "J. Tatum",
    number: "0",
    position: "F",
    pts: 29,
    reb: 9,
    ast: 6,
    fouls: 2,
    min: "36",
    fgm: 10,
    fga: 22,
    tpm: 4,
    tpa: 10,
    ftm: 5,
    fta: 6,
    oreb: 1,
    stl: 1,
    blk: 1,
    tov: 2,
    plusMinus: 5
  },
  {
    id: "1627759",
    name: "J. Brown",
    number: "7",
    position: "G-F",
    pts: 25,
    reb: 6,
    ast: 3,
    fouls: 3,
    min: "34",
    fgm: 9,
    fga: 18,
    tpm: 3,
    tpa: 7,
    ftm: 4,
    fta: 5,
    oreb: 1,
    stl: 1,
    blk: 0,
    tov: 2,
    plusMinus: 3
  },
  {
    id: "201950",
    name: "J. Holiday",
    number: "4",
    position: "G",
    pts: 13,
    reb: 5,
    ast: 6,
    fouls: 2,
    min: "32",
    fgm: 5,
    fga: 10,
    tpm: 2,
    tpa: 5,
    ftm: 1,
    fta: 2,
    oreb: 1,
    stl: 2,
    blk: 1,
    tov: 1,
    plusMinus: 4
  },
  {
    id: "1628401",
    name: "D. White",
    number: "9",
    position: "G",
    pts: 15,
    reb: 3,
    ast: 5,
    fouls: 1,
    min: "33",
    fgm: 5,
    fga: 11,
    tpm: 3,
    tpa: 7,
    ftm: 2,
    fta: 2,
    oreb: 0,
    stl: 1,
    blk: 2,
    tov: 1,
    plusMinus: 2
  },
  {
    id: "204001",
    name: "K. Porzingis",
    number: "8",
    position: "C-F",
    pts: 18,
    reb: 7,
    ast: 1,
    fouls: 3,
    min: "29",
    fgm: 7,
    fga: 14,
    tpm: 2,
    tpa: 6,
    ftm: 2,
    fta: 2,
    oreb: 2,
    stl: 0,
    blk: 2,
    tov: 0,
    plusMinus: 2
  }
]

const buildTeamStats = (players: SimPlayer[], teamFouls: number) => {
  const fgm = players.reduce((s, p) => s + p.fgm, 0)
  const fga = players.reduce((s, p) => s + p.fga, 0)
  const tpm = players.reduce((s, p) => s + p.tpm, 0)
  const tpa = players.reduce((s, p) => s + p.tpa, 0)
  const ftm = players.reduce((s, p) => s + p.ftm, 0)
  const fta = players.reduce((s, p) => s + p.fta, 0)
  const reb = players.reduce((s, p) => s + p.reb, 0)
  const oreb = players.reduce((s, p) => s + p.oreb, 0)
  const ast = players.reduce((s, p) => s + p.ast, 0)
  const tov = players.reduce((s, p) => s + p.tov, 0)
  const stl = players.reduce((s, p) => s + p.stl, 0)
  const blk = players.reduce((s, p) => s + p.blk, 0)

  return {
    fgm,
    fga,
    fgPct: fga > 0 ? `${((fgm / fga) * 100).toFixed(1)}%` : "-",
    tpm,
    tpa,
    tpPct: tpa > 0 ? `${((tpm / tpa) * 100).toFixed(1)}%` : "-",
    ftm,
    fta,
    ftPct: fta > 0 ? `${((ftm / fta) * 100).toFixed(1)}%` : "-",
    reb,
    oreb,
    dreb: reb - oreb,
    ast,
    tov,
    stl,
    blk,
    pitp: 44,
    fastBreak: 14,
    secondChance: 12,
    benchPts: 22,
    foulsTeam: teamFouls
  }
}

// ── Mock fantasy roster (drives the FantasySidebar while simulating) ─────────

type SimLine = {
  pts: number
  reb: number
  ast: number
  stl: number
  blk: number
  tov: number
  fgm: number
  fga: number
  tpm: number
  ftm: number
  fta: number
  fouls: number
}

const line = (l: Partial<SimLine>): SimLine => ({
  pts: 0,
  reb: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  tov: 0,
  fgm: 0,
  fga: 0,
  tpm: 0,
  ftm: 0,
  fta: 0,
  fouls: 0,
  ...l
})

// Live players from other simulated games (the main LAL @ BOS game is read
// straight from the SimPlayer objects so both overlays stay in sync).
const createOtherLive = () => ({
  // DEN @ PHX, Q3: starts below LeBron/Tatum and overtakes them mid-loop
  jokic: line({
    pts: 18,
    reb: 12,
    ast: 9,
    stl: 1,
    tov: 2,
    fgm: 7,
    fga: 12,
    tpm: 1,
    ftm: 3,
    fta: 4,
    fouls: 2
  }),
  // MIL @ NYK, OT: starts on top, gets overtaken, and fouls out of the tens
  giannis: line({
    pts: 34,
    reb: 14,
    ast: 5,
    stl: 2,
    blk: 2,
    tov: 4,
    fgm: 13,
    fga: 22,
    tpm: 1,
    ftm: 7,
    fta: 12,
    fouls: 3
  })
})

type OtherLive = ReturnType<typeof createOtherLive>

// Scripted deltas per simulator step (steps 1-10; step 0 resets everything)
const OTHER_LIVE_STEPS: Record<
  number,
  { who: keyof OtherLive; d: Partial<SimLine> }[]
> = {
  1: [{ who: "jokic", d: { pts: 3, tpm: 1, fgm: 1, fga: 1 } }],
  2: [
    { who: "jokic", d: { ast: 1 } },
    { who: "giannis", d: { fga: 1 } }
  ],
  3: [
    { who: "jokic", d: { reb: 1 } },
    { who: "giannis", d: { fouls: 1 } } // PF 4 (yellow)
  ],
  4: [{ who: "jokic", d: { pts: 2, fgm: 1, fga: 1 } }], // passes LeBron
  5: [
    { who: "jokic", d: { stl: 1 } },
    { who: "giannis", d: { tov: 1 } }
  ],
  6: [
    { who: "giannis", d: { pts: 2, ftm: 2, fta: 2 } },
    { who: "giannis", d: { fouls: 1 } } // PF 5 (red)
  ],
  7: [{ who: "jokic", d: { blk: 1 } }], // passes Giannis
  8: [
    { who: "giannis", d: { pts: 3, tpm: 1, fgm: 1, fga: 1 } },
    { who: "jokic", d: { ast: 1 } }
  ],
  9: [{ who: "giannis", d: { reb: 1 } }],
  10: [{ who: "jokic", d: { pts: 2, ftm: 2, fta: 2 } }]
}

const toIsoClock = (totalSeconds: number) => {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `PT${String(Math.floor(s / 60)).padStart(2, "0")}M${String(s % 60).padStart(2, "0")}.00S`
}

// Today at the given local time, as an ISO string
const todayAt = (hour: number, minute: number) => {
  const d = new Date()
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

// Today's local date as "YYYY-MM-DD"
const localDateKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// Steps in one loop. Step 0 resets everything.
export const SIM_STEP_COUNT = 19

export const createSimState = () => ({
  lalPlayers: createInitialLalPlayers(),
  bosPlayers: createInitialBosPlayers(),
  otherLive: createOtherLive(),
  lalScore: 102,
  bosScore: 104,
  lalFouls: 3,
  bosFouls: 3,
  // Shots so far, in the NBA's play-by-play format, for the streaks
  actions: [] as any[]
})

export type SimState = ReturnType<typeof createSimState>

const getClockAndPlay = (step: number): { clock: string; play: string } => {
  switch (step) {
    case 1:
      return {
        clock: "PT08M38.00S",
        play: "L. James makes 26' 3PT pullup jump shot (31 PTS)"
      }
    case 2:
      return {
        clock: "PT08M24.00S",
        play: "A. Davis defensive rebound (13 REB)"
      }
    case 3:
      return {
        clock: "PT08M15.00S",
        play: "A. Davis 2' cutting alley-oop dunk, assist by A. Reaves (6 AST)"
      }
    case 4:
      return {
        clock: "PT08M01.00S",
        play: "D. White steals ball from D. Russell, converts fastbreak layup (17 PTS)"
      }
    case 5:
      return {
        clock: "PT07M48.00S",
        play: "R. Hachimura shooting foul on J. Brown"
      }
    case 6:
      return {
        clock: "PT07M48.00S",
        play: "J. Brown makes free throw 2 of 2 (27 PTS)"
      }
    case 7:
      return {
        clock: "PT07M32.00S",
        play: "K. Porzingis blocks D. Russell 12' driving floating jump shot"
      }
    case 8:
      return {
        clock: "PT07M18.00S",
        play: "J. Tatum makes 24' 3PT jump shot from corner, assist by J. Holiday (7 AST)"
      }
    case 9:
      return {
        clock: "PT07M04.00S",
        play: "J. Brown personal foul (4th personal foul - foul trouble!)"
      }
    case 10:
      return {
        clock: "PT07M04.00S",
        play: "L. James makes free throw 2 of 2 (33 PTS)"
      }
    case 11:
      return {
        clock: "PT06M40.00S",
        play: "L. James makes 27' 3PT step back jump shot (36 PTS)"
      }
    case 12:
      return {
        clock: "PT06M15.00S",
        play: "L. James makes 25' 3PT pullup jump shot (39 PTS)"
      }
    case 13:
      return {
        clock: "PT05M50.00S",
        play: "A. Davis makes 1' putback dunk (28 PTS)"
      }
    case 14:
      return {
        clock: "PT05M30.00S",
        play: "J. Tatum misses 26' 3PT step back jump shot"
      }
    case 15:
      return {
        clock: "PT05M05.00S",
        play: "A. Davis makes 5' hook shot (30 PTS)"
      }
    case 16:
      return {
        clock: "PT04M45.00S",
        play: "J. Brown makes 24' 3PT jump shot (30 PTS)"
      }
    case 17:
      return {
        clock: "PT03M30.00S",
        play: "R. Hachimura misses 16' fadeaway jump shot"
      }
    case 18:
      return {
        clock: "PT02M00.00S",
        play: "J. Holiday makes 8' floating jump shot (15 PTS)"
      }
    default:
      return {
        clock: "PT08M45.00S",
        play: "4th Quarter - 8:45 remaining (LAL vs. BOS Live Simulation)"
      }
  }
}

type Shot = "2pt" | "3pt" | "freethrow"

// Adds a shot to the player's stats, the score and the play-by-play
const shoot = (
  state: SimState,
  step: number,
  playerId: string,
  actionType: Shot,
  made = true
) => {
  const isLal = state.lalPlayers.some((p) => p.id === playerId)
  const p = (isLal ? state.lalPlayers : state.bosPlayers).find(
    (player) => player.id === playerId
  )!
  const points = !made ? 0 : { "2pt": 2, "3pt": 3, freethrow: 1 }[actionType]
  const count = made ? 1 : 0

  p.pts += points
  if (actionType === "freethrow") {
    p.fta += 1
    p.ftm += count
  } else {
    p.fga += 1
    p.fgm += count
    if (actionType === "3pt") {
      p.tpa += 1
      p.tpm += count
    }
  }
  if (isLal) state.lalScore += points
  else state.bosScore += points

  state.actions.push({
    orderNumber: state.actions.length,
    period: 4,
    clock: getClockAndPlay(step).clock,
    teamTricode: isLal ? "LAL" : "BOS",
    personId: playerId,
    actionType,
    shotResult: made ? "Made" : "Missed"
  })
}

// Advances `state` in place to the given step
export const applySimStep = (state: SimState, step: number): void => {
  const lal = (id: string) => state.lalPlayers.find((p) => p.id === id)!
  const bos = (id: string) => state.bosPlayers.find((p) => p.id === id)!
  const score = (id: string, type: Shot) => shoot(state, step, id, type)
  const miss = (id: string, type: Shot, times = 1) => {
    for (let i = 0; i < times; i++) shoot(state, step, id, type, false)
  }

  switch (step) {
    case 0:
      Object.assign(state, createSimState())
      break

    // Step 1: LeBron 3PT (Scoring animation)
    case 1: {
      score("2544", "3pt")
      break
    }

    // Step 2: Anthony Davis defensive rebound (Purple flash)
    case 2: {
      const p = lal("203076")
      p.reb += 1
      break
    }

    // Step 3: Austin Reaves assist -> Anthony Davis dunk (Blue assist + green scorer)
    case 3: {
      const reaves = lal("1630559")
      reaves.ast += 1
      score("203076", "2pt")
      break
    }

    // Step 4: Derrick White steal and fastbreak (Steal 4th stat + scoring)
    case 4: {
      const white = bos("1628401")
      white.stl += 1
      score("1628401", "2pt")
      break
    }

    // Step 5: Rui Hachimura foul (Team foul bump + bonus)
    case 5: {
      const rui = lal("1629060")
      rui.fouls += 1
      state.lalFouls += 1
      break
    }

    // Step 6: Jaylen Brown 2 FTs (Scorer flash)
    case 6: {
      score("1627759", "freethrow")
      score("1627759", "freethrow")
      break
    }

    // Step 7: Kristaps Porzingis block (Block in 4th stat slot)
    case 7: {
      const kp = bos("204001")
      kp.blk += 1
      break
    }

    // Step 8: Jrue Holiday rebound + assist -> Tatum corner 3PT
    case 8: {
      const holiday = bos("201950")
      holiday.reb += 1
      holiday.ast += 1
      score("1628369", "3pt")
      break
    }

    // Step 9: Jaylen Brown 4th foul (Triggers FOUL DANGER alert)
    case 9: {
      const brown = bos("1627759")
      brown.fouls = 4 // Foul danger state!
      state.bosFouls += 1
      break
    }

    // Step 10: LeBron James makes 2 free throws
    case 10: {
      score("2544", "freethrow")
      score("2544", "freethrow")
      break
    }

    // Steps 11 to 15: the Lakers go on a 15-0 run while Tatum goes cold.
    // Step 11: LeBron 3PT (5-0)
    case 11: {
      miss("1628369", "3pt")
      score("2544", "3pt")
      break
    }

    // Step 12: LeBron's third basket in 3 minutes (LeBron hot, 8-0 warm-up)
    case 12: {
      miss("1628369", "2pt")
      score("2544", "3pt")
      break
    }

    // Step 13: Davis dunk (10-0, Lakers on fire)
    case 13: {
      miss("1628369", "2pt")
      score("203076", "2pt")
      break
    }

    // Step 14: Reaves 3PT (13-0), then Tatum's 5th straight miss (Tatum cold)
    case 14: {
      miss("1628369", "2pt")
      score("1630559", "3pt")
      miss("1628369", "3pt")
      break
    }

    // Step 15: LeBron misses and cools off, Davis scores (15-0, second milestone)
    case 15: {
      miss("2544", "2pt")
      score("203076", "2pt")
      break
    }

    // Step 16: Brown 3PT ends the run
    case 16: {
      score("1627759", "3pt")
      break
    }

    // Step 17: seven straight Lakers misses (Lakers cold)
    case 17: {
      miss("1626156", "3pt", 3)
      miss("1629060", "2pt", 4)
      break
    }

    // Step 18: ten straight misses, and no Lakers points for 3 minutes
    case 18: {
      miss("1630559", "2pt", 3)
      score("201950", "2pt")
      break
    }
  }

  // Tick the other simulated live games for the fantasy sidebar
  for (const { who, d } of OTHER_LIVE_STEPS[step] || []) {
    const target = state.otherLive[who]
    for (const key of Object.keys(d) as (keyof SimLine)[]) {
      target[key] += d[key] ?? 0
    }
  }
}

/**
 * Mock fantasy roster for the FantasySidebar: 5 live, 2 upcoming, 2 final.
 * The 3 main-game players mirror the live SimPlayer stats, so the top bar
 * and sidebar stay in sync.
 */
export const buildSimFantasySnapshot = (
  state: SimState,
  step: number
): FantasySnapshot => {
  const mainClock = getClockAndPlay(step).clock
  const mainStatus = formatLive(mainClock, 4)

  const make = (
    espnId: number,
    name: string,
    tricode: string,
    gameId: string,
    status: FantasyPlayer["status"],
    statusText: string,
    tipoffUtc: string,
    s: SimLine,
    clockInfo?: { period: number; clockSeconds: number }
  ): FantasyPlayer => {
    const stats = {
      pts: s.pts,
      reb: s.reb,
      ast: s.ast,
      stl: s.stl,
      blk: s.blk,
      tov: s.tov,
      fgm: s.fgm,
      fga: s.fga,
      tpm: s.tpm,
      ftm: s.ftm,
      fta: s.fta,
      fouls: s.fouls
    }
    return {
      espnId,
      nbaPersonId: String(espnId),
      name,
      tricode,
      gameId,
      status,
      statusText,
      ...(clockInfo ?? {}),
      tipoffUtc,
      matched: true,
      stats,
      fpts: calculateEspnFantasyPoints(stats)
    }
  }

  const mainSeconds = parseIsoClockSeconds(mainClock) ?? 0
  const main = (
    espnId: number,
    name: string,
    tricode: string,
    pool: SimPlayer[],
    id: string
  ) =>
    make(
      espnId,
      name,
      tricode,
      "SIM-MAIN",
      "live",
      mainStatus,
      todayAt(19, 0),
      pool.find((p) => p.id === id)!,
      { period: 4, clockSeconds: mainSeconds }
    )

  const finalLine = (l: Partial<SimLine>) => line(l)
  const otSeconds = Math.max(0, 45 - 2 * step)
  const q3Seconds = Math.max(0, 402 - 20 * step)

  // Deliberately unsorted: the sidebar's own sorting is what's under test
  const players: FantasyPlayer[] = [
    make(
      9004,
      "Giannis Antetokounmpo",
      "MIL",
      "SIM-OT",
      "live",
      formatLive(toIsoClock(otSeconds), 5),
      todayAt(18, 0),
      state.otherLive.giannis,
      { period: 5, clockSeconds: otSeconds }
    ),
    make(
      9006,
      "Anthony Edwards",
      "MIN",
      "SIM-PRE2",
      "pre",
      formatTipoff(todayAt(22, 0)),
      todayAt(22, 0),
      line({})
    ),
    make(
      9007,
      "Luka Dončić",
      "DAL",
      "SIM-FIN1",
      "final",
      "FINAL",
      todayAt(16, 0),
      finalLine({
        pts: 41,
        reb: 9,
        ast: 11,
        stl: 2,
        blk: 1,
        tov: 4,
        fgm: 14,
        fga: 27,
        tpm: 5,
        ftm: 8,
        fta: 9,
        fouls: 3
      })
    ),
    main(9001, "LeBron James", "LAL", state.lalPlayers, "2544"),
    make(
      9005,
      "Stephen Curry",
      "GSW",
      "SIM-PRE1",
      "pre",
      formatTipoff(todayAt(19, 30)),
      todayAt(19, 30),
      line({})
    ),
    make(
      9008,
      "Shai Gilgeous-Alexander",
      "OKC",
      "SIM-FIN2",
      "final",
      "FINAL",
      todayAt(16, 30),
      finalLine({
        pts: 32,
        reb: 5,
        ast: 6,
        stl: 1,
        blk: 0,
        tov: 2,
        fgm: 11,
        fga: 21,
        tpm: 2,
        ftm: 8,
        fta: 8,
        fouls: 2
      })
    ),
    make(
      9003,
      "Nikola Jokić",
      "DEN",
      "SIM-Q3",
      "live",
      formatLive(toIsoClock(q3Seconds), 3),
      todayAt(18, 30),
      state.otherLive.jokic,
      { period: 3, clockSeconds: q3Seconds }
    ),
    main(9002, "Jayson Tatum", "BOS", state.bosPlayers, "1628369"),
    main(9009, "Jaylen Brown", "BOS", state.bosPlayers, "1627759")
  ]

  return {
    type: "UPDATE_FANTASY",
    status: { state: "ok" },
    players,
    updatedAt: Date.now(),
    scoreboardDate: localDateKey()
  }
}

// Both teams scored just before the script starts, so neither begins cold
const OPENING_BASKET = {
  orderNumber: -1,
  period: 4,
  clock: "PT08M50.00S",
  actionType: "2pt",
  shotResult: "Made"
}

// UPDATE_BOXSCORE message for the main LAL @ BOS game
export const buildSimPayload = (state: SimState, step: number): any => {
  const clockInfo = getClockAndPlay(step)

  return {
    type: "UPDATE_BOXSCORE",
    clock: clockInfo.clock,
    period: 4,
    gameStatus: 2,
    latestPlay: clockInfo.play,
    latestPlayClock: clockInfo.clock,
    latestPlayPeriod: 4,
    streaks: getStreaks(
      [
        { ...OPENING_BASKET, teamTricode: "LAL" },
        { ...OPENING_BASKET, teamTricode: "BOS" },
        ...state.actions
      ],
      "LAL",
      "BOS"
    ),
    awayTeam: {
      score: state.lalScore,
      tricode: "LAL",
      name: "Lakers",
      timeouts: 3,
      fouls: state.lalFouls,
      inBonus: state.lalFouls >= 5,
      onCourt: state.lalPlayers.map((p) => ({ ...p })),
      teamStats: buildTeamStats(state.lalPlayers, state.lalFouls)
    },
    homeTeam: {
      score: state.bosScore,
      tricode: "BOS",
      name: "Celtics",
      timeouts: 2,
      fouls: state.bosFouls,
      inBonus: state.bosFouls >= 5,
      onCourt: state.bosPlayers.map((p) => ({ ...p })),
      teamStats: buildTeamStats(state.bosPlayers, state.bosFouls)
    }
  }
}
