// NBA.com team IDs and names by tricode
export const NBA_TEAMS: Record<string, { id: number; name: string }> = {
  ATL: { id: 1610612737, name: "Hawks" },
  BKN: { id: 1610612751, name: "Nets" },
  BOS: { id: 1610612738, name: "Celtics" },
  CHA: { id: 1610612766, name: "Hornets" },
  CHI: { id: 1610612741, name: "Bulls" },
  CLE: { id: 1610612739, name: "Cavaliers" },
  DAL: { id: 1610612742, name: "Mavericks" },
  DEN: { id: 1610612743, name: "Nuggets" },
  DET: { id: 1610612765, name: "Pistons" },
  GSW: { id: 1610612744, name: "Warriors" },
  HOU: { id: 1610612745, name: "Rockets" },
  IND: { id: 1610612754, name: "Pacers" },
  LAC: { id: 1610612746, name: "Clippers" },
  LAL: { id: 1610612747, name: "Lakers" },
  MEM: { id: 1610612763, name: "Grizzlies" },
  MIA: { id: 1610612748, name: "Heat" },
  MIL: { id: 1610612749, name: "Bucks" },
  MIN: { id: 1610612750, name: "Timberwolves" },
  NOP: { id: 1610612740, name: "Pelicans" },
  NYK: { id: 1610612752, name: "Knicks" },
  OKC: { id: 1610612760, name: "Thunder" },
  ORL: { id: 1610612753, name: "Magic" },
  PHI: { id: 1610612755, name: "76ers" },
  PHX: { id: 1610612756, name: "Suns" },
  POR: { id: 1610612757, name: "Trail Blazers" },
  SAC: { id: 1610612758, name: "Kings" },
  SAS: { id: 1610612759, name: "Spurs" },
  TOR: { id: 1610612761, name: "Raptors" },
  UTA: { id: 1610612762, name: "Jazz" },
  WAS: { id: 1610612764, name: "Wizards" }
}

// Preseason opponents from outside the NBA have no entry: show the tricode
export const teamName = (tricode: string) => NBA_TEAMS[tricode]?.name ?? tricode

export const teamLogoUrl = (tricode: string): string | null => {
  const team = NBA_TEAMS[tricode]
  return team
    ? `https://cdn.nba.com/logos/nba/${team.id}/primary/D/logo.svg`
    : null
}
