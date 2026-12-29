import type { LeagueSchedule } from "~shared/types"

// Keeps the teams and start times from NBA.com's 8 MB league schedule, keyed
// by US Eastern date ("YYYY-MM-DD")
export const parseLeagueSchedule = (data: any): LeagueSchedule => {
  const schedule: LeagueSchedule = {}
  const gameDates = data?.leagueSchedule?.gameDates || []
  for (const gd of gameDates) {
    const rawDate = gd?.gameDate || ""
    const parts = rawDate.split(" ")[0].split("/")
    if (parts.length !== 3) continue
    const [month, day, year] = parts
    const key = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`
    const games: any[] = Array.isArray(gd.games) ? gd.games : []
    schedule[key] = games.map((game) => ({
      away: game?.awayTeam?.teamTricode || "TBD",
      home: game?.homeTeam?.teamTricode || "TBD",
      startsAt: game?.gameDateTimeUTC || ""
    }))
  }
  return schedule
}
