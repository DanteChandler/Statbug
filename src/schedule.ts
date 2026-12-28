// Turns NBA.com's league schedule into game counts keyed by "YYYY-MM-DD"
export const parseLeagueScheduleCounts = (
  data: any
): Record<string, number> => {
  const counts: Record<string, number> = {}
  const gameDates = data?.leagueSchedule?.gameDates || []
  for (const gd of gameDates) {
    const rawDate = gd?.gameDate || ""
    const parts = rawDate.split(" ")[0].split("/")
    if (parts.length === 3) {
      const year = parts[2]
      const month = parts[0].padStart(2, "0")
      const day = parts[1].padStart(2, "0")
      const key = `${year}-${month}-${day}`
      const numGames = Array.isArray(gd.games) ? gd.games.length : 0
      counts[key] = numGames
    }
  }
  return counts
}
