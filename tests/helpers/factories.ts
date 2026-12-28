import type { EspnRosterEntry, FantasyPlayer } from "~shared/types"

export const fantasyPlayer = (
  overrides: Partial<FantasyPlayer> = {}
): FantasyPlayer => ({
  espnId: 1,
  nbaPersonId: "1",
  name: "Test Player",
  tricode: "LAL",
  gameId: "G1",
  status: "live",
  statusText: "Q1 10:00",
  tipoffUtc: "2026-12-28T00:00:00Z",
  matched: true,
  stats: { fouls: 0 },
  fpts: 0,
  ...overrides
})

// proTeamId 13 is LAL
export const rosterEntry = (
  overrides: Partial<EspnRosterEntry> = {}
): EspnRosterEntry => ({
  espnId: 1,
  fullName: "LeBron James",
  proTeamId: 13,
  lineupSlotId: 0,
  ...overrides
})

// Scoreboard game in NBA.com's shape: BOS @ LAL, in progress
export const nbaGame = (overrides: Record<string, unknown> = {}): any => ({
  gameId: "G1",
  gameStatus: 2,
  gameStatusText: "Q3 4:12",
  period: 3,
  gameClock: "PT04M12.00S",
  gameTimeUTC: "2026-12-29T00:30:00Z",
  homeTeam: { teamTricode: "LAL" },
  awayTeam: { teamTricode: "BOS" },
  ...overrides
})

export const nbaStatistics = (overrides: Record<string, unknown> = {}) => ({
  points: 0,
  reboundsTotal: 0,
  reboundsOffensive: 0,
  assists: 0,
  steals: 0,
  blocks: 0,
  turnovers: 0,
  fieldGoalsMade: 0,
  fieldGoalsAttempted: 0,
  threePointersMade: 0,
  threePointersAttempted: 0,
  freeThrowsMade: 0,
  freeThrowsAttempted: 0,
  foulsPersonal: 0,
  plusMinusPoints: 0,
  minutes: "PT10M00.00S",
  ...overrides
})

// "LeBron James" -> a boxscore player with first/family/display names
export const nbaPlayer = (
  fullName: string,
  statistics: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {}
): any => {
  const [firstName, ...rest] = fullName.split(" ")
  const familyName = rest.join(" ")
  return {
    personId: 100,
    firstName,
    familyName,
    name: fullName,
    nameI: `${firstName[0]}. ${familyName}`,
    jerseyNum: "1",
    position: "G",
    oncourt: "1",
    statistics: nbaStatistics(statistics),
    ...overrides
  }
}

const nbaTeam = (
  teamTricode: string,
  teamName: string,
  score: number,
  players: any[]
) => ({
  teamTricode,
  teamName,
  score,
  timeoutsRemaining: 4,
  inBonus: "0",
  players,
  statistics: {
    ...nbaStatistics(),
    fieldGoalsPercentage: 0.4567,
    threePointersPercentage: 0,
    freeThrowsPercentage: 1,
    reboundsDefensive: 0,
    pointsInThePaint: 30,
    pointsFastBreak: 8,
    pointsSecondChance: 6,
    benchPoints: 20,
    foulsTeam: 3
  }
})

// Full NBA.com boxscore `game`: BOS @ LAL, in progress
export const nbaBoxscoreGame = (
  overrides: Record<string, unknown> = {}
): any => ({
  ...nbaGame(),
  awayTeam: nbaTeam("BOS", "Celtics", 80, [
    nbaPlayer("Jayson Tatum", { points: 20 }, { personId: 1628369 })
  ]),
  homeTeam: nbaTeam("LAL", "Lakers", 82, [
    nbaPlayer("LeBron James", { points: 25 }, { personId: 2544 }),
    nbaPlayer("Bench Player", {}, { personId: 9, oncourt: "0" })
  ]),
  ...overrides
})

export const overlayPlayer = (
  overrides: Record<string, unknown> = {}
): any => ({
  id: 2544,
  name: "L. James",
  number: "23",
  position: "F",
  pts: 20,
  reb: 5,
  ast: 6,
  fouls: 2,
  min: "30",
  fgm: 8,
  fga: 15,
  tpm: 1,
  tpa: 4,
  ftm: 3,
  fta: 4,
  oreb: 1,
  stl: 1,
  blk: 0,
  tov: 2,
  plusMinus: 7,
  ...overrides
})

// UPDATE_BOXSCORE message as sent to the overlay, one player per team
export const boxscoreMessage = (
  james: Record<string, unknown> = {},
  overrides: Record<string, unknown> = {}
): any => {
  const team = (tricode: string, name: string, onCourt: any[]) => ({
    score: 80,
    tricode,
    name,
    timeouts: 3,
    fouls: 2,
    inBonus: false,
    onCourt,
    teamStats: { fgm: 30, fga: 60, fgPct: "50.0%", benchPts: 22 }
  })
  return {
    type: "UPDATE_BOXSCORE",
    clock: "PT05M00.00S",
    period: 3,
    gameStatus: 2,
    latestPlay: "James makes layup",
    latestPlayClock: "PT05M10.00S",
    latestPlayPeriod: 3,
    awayTeam: team("BOS", "Celtics", [
      overlayPlayer({ id: 1628369, name: "J. Tatum", number: "0" })
    ]),
    homeTeam: team("LAL", "Lakers", [overlayPlayer(james)]),
    ...overrides
  }
}
