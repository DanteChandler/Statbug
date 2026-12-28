import { currentEspnSeason } from "~shared/settings"
import type { EspnConfig, EspnRosterEntry, FantasyStatus } from "~shared/types"

// ESPN proTeamId -> NBA.com tricode. Using ids avoids ESPN/NBA tricode
// mismatches (ESPN: NO, GS, NY, SA, UTAH, WSH).
export const ESPN_TEAM_ID_TO_NBA_TRICODE: Record<number, string> = {
  1: "ATL",
  2: "BOS",
  3: "NOP", // ESPN uses NO, NBA.com uses NOP
  4: "CHI",
  5: "CLE",
  6: "DAL",
  7: "DEN",
  8: "DET",
  9: "GSW", // ESPN uses GS, NBA.com uses GSW
  10: "HOU",
  11: "IND",
  12: "LAC",
  13: "LAL",
  14: "MIA",
  15: "MIL",
  16: "MIN",
  17: "BKN",
  18: "NYK", // ESPN uses NY, NBA.com uses NYK
  19: "ORL",
  20: "PHI",
  21: "PHX",
  22: "POR",
  23: "SAC",
  24: "SAS", // ESPN uses SA, NBA.com uses SAS
  25: "OKC",
  26: "UTA", // ESPN uses UTAH, NBA.com uses UTA
  27: "WAS", // ESPN uses WSH, NBA.com uses WAS
  28: "TOR",
  29: "MEM",
  30: "CHA"
}

// Lineup slots: 0-11 are active starting slots, 12 is Bench, 13/14 are IR.
export const BENCH_SLOT = 12
export const IR_SLOTS = new Set([13, 14])

let loggedRosterShape = false

export const buildRosterUrl = ({
  seasonId = currentEspnSeason(),
  leagueId,
  teamId
}: EspnConfig) =>
  `https://lm-api-reads.fantasy.espn.com/apis/v3/games/fba/seasons/${seasonId}/segments/0/leagues/${leagueId}?forTeamId=${teamId}&view=mRoster`

// Error carrying a status the UI/background can surface.
export class EspnFetchError extends Error {
  status: FantasyStatus
  constructor(status: FantasyStatus) {
    super(status.message || status.state)
    this.status = status
  }
}

/**
 * Extracts the active-lineup players (slots 0-11, no Bench/IR) for `teamId`
 * from an ESPN `view=mRoster` response.
 */
export const parseActiveRoster = (
  json: any,
  teamId: number
): EspnRosterEntry[] => {
  const team = (json?.teams || []).find((t: any) => t?.id === teamId)
  if (!team) {
    throw new EspnFetchError({
      state: "bad_config",
      message: `Team ${teamId} not found in this ESPN league.`
    })
  }

  // Prefer the explicit current-scoring-period roster when ESPN includes it
  const useCurrent = Array.isArray(team.rosterForCurrentScoringPeriod?.entries)
  const entries: any[] = useCurrent
    ? team.rosterForCurrentScoringPeriod.entries
    : team.roster?.entries || []

  if (!loggedRosterShape) {
    loggedRosterShape = true
    const slotCounts: Record<number, number> = {}
    for (const e of entries)
      slotCounts[e?.lineupSlotId] = (slotCounts[e?.lineupSlotId] || 0) + 1
    console.debug(
      `[Statbug] ESPN roster source: ${useCurrent ? "rosterForCurrentScoringPeriod" : "roster"}; lineupSlotId counts:`,
      slotCounts
    )
  }

  const result: EspnRosterEntry[] = []
  for (const entry of entries) {
    const slot = entry?.lineupSlotId
    if (typeof slot !== "number" || slot === BENCH_SLOT || IR_SLOTS.has(slot))
      continue
    if (slot < 0 || slot > 11) {
      console.warn(`[Statbug] Unexpected ESPN lineupSlotId ${slot}; skipping.`)
      continue
    }
    const player = entry?.playerPoolEntry?.player
    if (!player?.fullName) continue
    result.push({
      espnId: Number(player.id ?? entry.playerId),
      fullName: player.fullName,
      proTeamId: Number(player.proTeamId),
      lineupSlotId: slot
    })
  }
  return result
}

// `credentials: "include"` attaches the user's swid / espn_s2 cookies so
// private leagues work without manual token entry.
export const fetchEspnRoster = async (
  config: EspnConfig
): Promise<EspnRosterEntry[]> => {
  let res: Response
  try {
    res = await fetch(buildRosterUrl(config), {
      method: "GET",
      credentials: "include",
      // Never serve a stale cached roster after a lineup change on ESPN
      cache: "no-store"
    })
  } catch (err) {
    throw new EspnFetchError({
      state: "error",
      message: `Could not reach ESPN: ${err instanceof Error ? err.message : String(err)}`
    })
  }

  if (res.status === 401 || res.status === 403) {
    throw new EspnFetchError({
      state: "needs_login",
      message:
        "ESPN denied access. Make sure you are signed in to ESPN in this Chrome profile."
    })
  }
  if (res.status === 404) {
    throw new EspnFetchError({
      state: "bad_config",
      message: "ESPN league/season not found. Check your team URL."
    })
  }
  if (!res.ok) {
    throw new EspnFetchError({
      state: "error",
      message: `ESPN returned ${res.status}.`
    })
  }

  let json: any
  try {
    json = await res.json()
  } catch {
    throw new EspnFetchError({
      state: "needs_login",
      message: "ESPN returned a non-JSON response. Try signing in to ESPN."
    })
  }
  return parseActiveRoster(json, config.teamId)
}
