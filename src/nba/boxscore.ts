import { formatMinutes } from "./format"
import { getStreaks, NO_STREAKS } from "./streaks"

// Helper function to extract and format stats for the 5 players currently on the court
export const getOnCourtPlayers = (team: any) => {
  return team.players
    .filter((p: any) => p.oncourt === "1")
    .slice(0, 5)
    .map((p: any) => ({
      id: p.personId,
      name: p.nameI,
      // Jersey number shown as a small badge next to the name
      number: p.jerseyNum || "",
      position: p.position || "",
      pts: p.statistics.points,
      reb: p.statistics.reboundsTotal,
      ast: p.statistics.assists,
      fouls: p.statistics.foulsPersonal,
      min: formatMinutes(p.statistics.minutes, p.statistics.minutesCalculated),
      fgm: p.statistics.fieldGoalsMade,
      fga: p.statistics.fieldGoalsAttempted,
      tpm: p.statistics.threePointersMade,
      tpa: p.statistics.threePointersAttempted,
      ftm: p.statistics.freeThrowsMade,
      fta: p.statistics.freeThrowsAttempted,
      oreb: p.statistics.reboundsOffensive,
      stl: p.statistics.steals,
      blk: p.statistics.blocks,
      tov: p.statistics.turnovers,
      plusMinus: p.statistics.plusMinusPoints
    }))
}

// Helper to build team-level stats for the team stats drawer
export const getTeamStats = (team: any) => ({
  fgm: team.statistics.fieldGoalsMade,
  fga: team.statistics.fieldGoalsAttempted,
  fgPct: team.statistics.fieldGoalsPercentage
    ? `${(team.statistics.fieldGoalsPercentage * 100).toFixed(1)}%`
    : "-",
  tpm: team.statistics.threePointersMade,
  tpa: team.statistics.threePointersAttempted,
  tpPct: team.statistics.threePointersPercentage
    ? `${(team.statistics.threePointersPercentage * 100).toFixed(1)}%`
    : "-",
  ftm: team.statistics.freeThrowsMade,
  fta: team.statistics.freeThrowsAttempted,
  ftPct: team.statistics.freeThrowsPercentage
    ? `${(team.statistics.freeThrowsPercentage * 100).toFixed(1)}%`
    : "-",
  reb: team.statistics.reboundsTotal,
  oreb: team.statistics.reboundsOffensive,
  dreb: team.statistics.reboundsDefensive,
  ast: team.statistics.assists,
  tov: team.statistics.turnovers,
  stl: team.statistics.steals,
  blk: team.statistics.blocks,
  pitp: team.statistics.pointsInThePaint,
  fastBreak: team.statistics.pointsFastBreak,
  secondChance: team.statistics.pointsSecondChance,
  benchPts: team.statistics.benchPoints,
  foulsTeam: team.statistics.foulsTeam
})

// Builds the message the top bar renders from an NBA boxscore and its plays
export const buildBoxscorePayload = (
  game: any,
  actions: any[],
  fetchedAt: number
) => {
  // Grab the last 5 plays with descriptions for the play-by-play ticker
  const recentPlays: { text: string; clock: string; period: number }[] = []
  for (let i = actions.length - 1; i >= 0 && recentPlays.length < 5; i--) {
    const a = actions[i]
    if (a.description) {
      recentPlays.push({
        text: a.description,
        // Game clock at the time the play happened
        clock: a.clock || "",
        period: a.period || 0
      })
    }
  }

  const latestPlay = recentPlays[0] || {
    text:
      game.gameStatus === 1
        ? "Awaiting tip-off..."
        : "Waiting for play data...",
    clock: "",
    period: 0
  }

  return {
    type: "UPDATE_BOXSCORE",
    // Identifies this data fetch so the overlay can ignore the 1s re-sends
    // of the same snapshot (otherwise its local game clock would freeze)
    fetchedAt,
    clock: game.gameClock,
    period: game.period,
    gameStatus: game.gameStatus,
    // Most recent play for the ticker
    latestPlay: latestPlay.text,
    latestPlayClock: latestPlay.clock,
    latestPlayPeriod: latestPlay.period,
    // Hot and cold teams and players, for the overlay's fire and frost
    streaks:
      game.gameStatus === 2
        ? getStreaks(
            actions,
            game.awayTeam.teamTricode,
            game.homeTeam.teamTricode
          )
        : NO_STREAKS,
    awayTeam: {
      score: game.awayTeam.score,
      tricode: game.awayTeam.teamTricode,
      name: game.awayTeam.teamName,
      timeouts: game.awayTeam.timeoutsRemaining,
      fouls: game.awayTeam.statistics.foulsTeam,
      inBonus: game.awayTeam.inBonus == 1,
      onCourt: getOnCourtPlayers(game.awayTeam),
      // Full team stats for the slide-down drawer
      teamStats: getTeamStats(game.awayTeam)
    },
    homeTeam: {
      score: game.homeTeam.score,
      tricode: game.homeTeam.teamTricode,
      name: game.homeTeam.teamName,
      timeouts: game.homeTeam.timeoutsRemaining,
      fouls: game.homeTeam.statistics.foulsTeam,
      inBonus: game.homeTeam.inBonus == 1,
      onCourt: getOnCourtPlayers(game.homeTeam),
      teamStats: getTeamStats(game.homeTeam)
    }
  }
}
