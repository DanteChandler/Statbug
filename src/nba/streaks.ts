// Works out who is hot or cold from a game's play-by-play. All times are game
// clock, never real time.

export type StreakEffect = {
  kind: "hot" | "cold"
  // 0 is the faint warm-up before a run counts. Each rise is a new milestone,
  // which the overlay marks with the big animation and the label.
  level: number
  label: string
  // For the compact bar
  shortLabel: string
}

export type Streaks = {
  away: StreakEffect | null
  home: StreakEffect | null
  // By player ID. Only players who are hot or cold right now.
  players: Record<string, StreakEffect>
}

const WARM_RUN = 8
const HOT_RUN = 10
const COLD_TEAM_MISSES = 7
const COLD_TEAM_SECONDS = 180
const HOT_PLAYER_MAKES = 3
const HOT_PLAYER_SECONDS = 180
// Counts however long it takes
const HOT_PLAYER_STRAIGHT = 5
const COLD_PLAYER_MISSES = 5

export const NO_STREAKS: Streaks = { away: null, home: null, players: {} }

// Seconds of game time played when the action happened
const elapsedSeconds = (action: any): number | null => {
  const m = /^PT(\d+)M(\d+(?:\.\d+)?)S$/.exec(action.clock || "")
  const period = Number(action.period)
  if (!m || !(period >= 1)) return null
  const left = Number(m[1]) * 60 + Number(m[2])
  return period <= 4 ? period * 720 - left : 4 * 720 + (period - 4) * 300 - left
}

const pointsFor = (action: any): number =>
  action.actionType === "freethrow" ? 1 : action.actionType === "2pt" ? 2 : 3

type TeamCount = { run: number; misses: number; lastScoredAt: number }

type PlayerCount = {
  straightMakes: number
  misses: number
  recentMakes: number[]
  hotMakes: number
}

const describeRun = (run: number): StreakEffect | null => {
  if (run < WARM_RUN) return null
  const label = run < HOT_RUN ? "" : `${run}-0 run`
  return {
    kind: "hot",
    level: run < HOT_RUN ? 0 : Math.floor(run / 5) - 1,
    label,
    shortLabel: label
  }
}

const describeColdTeam = (
  misses: number,
  drySeconds: number
): StreakEffect | null => {
  const missing = misses >= COLD_TEAM_MISSES
  const dry = drySeconds >= COLD_TEAM_SECONDS
  if (!missing && !dry) return null

  const minutes = Math.floor(drySeconds / 60)
  const missLabel = `${misses} straight misses`
  return {
    kind: "cold",
    // Misses count at 7, 10, 15, 20...; time at 3 minutes, then every minute
    level:
      (missing ? Math.max(1, Math.floor(misses / 5)) : 0) +
      (dry ? minutes - 2 : 0),
    label: !missing
      ? `No points in ${minutes} min`
      : dry
        ? `${missLabel}, no points in ${minutes} min`
        : missLabel,
    shortLabel: missing ? missLabel : `No points in ${minutes} min`
  }
}

const describePlayer = (
  player: PlayerCount,
  now: number
): StreakEffect | null => {
  const effect = (kind: "hot" | "cold", level: number, label: string) => ({
    kind,
    level,
    label,
    shortLabel: label
  })
  const lastMake = player.recentMakes[player.recentMakes.length - 1]
  if (player.hotMakes > 0 && now - lastMake < HOT_PLAYER_SECONDS)
    return effect(
      "hot",
      Math.floor((player.hotMakes - 1) / 2),
      `${player.hotMakes} made`
    )
  if (player.misses >= COLD_PLAYER_MISSES)
    return effect(
      "cold",
      Math.floor((player.misses - 3) / 2),
      `${player.misses} missed`
    )
  return null
}

const countMake = (player: PlayerCount, now: number) => {
  player.misses = 0
  player.straightMakes++
  const lastMake = player.recentMakes[player.recentMakes.length - 1]
  const wentQuiet = now - lastMake >= HOT_PLAYER_SECONDS
  if (wentQuiet) player.hotMakes = 0
  player.recentMakes = player.recentMakes.filter(
    (at) => now - at <= HOT_PLAYER_SECONDS
  )
  player.recentMakes.push(now)

  if (player.hotMakes > 0) player.hotMakes++
  else if (player.straightMakes >= HOT_PLAYER_STRAIGHT)
    player.hotMakes = player.straightMakes
  else if (player.recentMakes.length >= HOT_PLAYER_MAKES)
    player.hotMakes = player.recentMakes.length
}

const countMiss = (player: PlayerCount) => {
  player.straightMakes = 0
  player.misses++
  // Three new makes are needed to get hot again. A miss before that is fine.
  if (player.hotMakes > 0) player.recentMakes = []
  player.hotMakes = 0
}

/**
 * Current streaks from the whole play-by-play. It starts from scratch every
 * time because the NBA corrects earlier plays, and lists some out of order.
 */
export const getStreaks = (
  actions: any[],
  awayTricode: string,
  homeTricode: string
): Streaks => {
  const teams: Record<string, TeamCount> = {
    [awayTricode]: { run: 0, misses: 0, lastScoredAt: 0 },
    [homeTricode]: { run: 0, misses: 0, lastScoredAt: 0 }
  }
  const players: Record<string, PlayerCount> = {}
  let now = 0

  const ordered = [...actions].sort(
    (a, b) => (a.orderNumber ?? 0) - (b.orderNumber ?? 0)
  )
  for (const action of ordered) {
    now = Math.max(now, elapsedSeconds(action) ?? now)

    const made = action.shotResult === "Made"
    // Missed end-of-quarter heaves have no result, so they never count
    if (!made && action.shotResult !== "Missed") continue
    const team = teams[action.teamTricode]
    if (!team) continue
    const isFreeThrow = action.actionType === "freethrow"

    if (made) {
      const other =
        teams[action.teamTricode === awayTricode ? homeTricode : awayTricode]
      other.run = 0
      team.run += pointsFor(action)
      team.lastScoredAt = now
    }
    if (isFreeThrow) continue

    team.misses = made ? 0 : team.misses + 1
    if (!action.personId) continue
    const player = (players[action.personId] ??= {
      straightMakes: 0,
      misses: 0,
      recentMakes: [],
      hotMakes: 0
    })
    made ? countMake(player, now) : countMiss(player)
  }

  const describeTeam = (tricode: string, otherTricode: string) => {
    const { run, misses, lastScoredAt } = teams[tricode]
    const hot = describeRun(run)
    if (hot) return hot
    // The other team's run already tells this story
    if (teams[otherTricode].run >= WARM_RUN) return null
    return describeColdTeam(misses, now - lastScoredAt)
  }

  const result: Streaks = {
    away: describeTeam(awayTricode, homeTricode),
    home: describeTeam(homeTricode, awayTricode),
    players: {}
  }
  for (const [id, player] of Object.entries(players)) {
    const effect = describePlayer(player, now)
    if (effect) result.players[id] = effect
  }
  return result
}

// Which streaks reached a new milestone: "away", "home" or a player ID
export const getNewMilestones = (next: Streaks, prev: Streaks): string[] => {
  const flatten = (s: Streaks): Record<string, StreakEffect | null> => ({
    ...s.players,
    away: s.away,
    home: s.home
  })
  const before = flatten(prev)
  return Object.entries(flatten(next))
    .filter(([key, effect]) => {
      if (!effect) return false
      const old = before[key]
      return effect.level > (old?.kind === effect.kind ? old.level : 0)
    })
    .map(([key]) => key)
}
