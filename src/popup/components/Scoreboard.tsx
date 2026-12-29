import type { CSSProperties, ReactNode } from "react"

import { teamName } from "~nba/teams"
import { NBA_COLORS } from "~overlay/team-colors"
import { TeamLogo } from "~shared/TeamLogo"

import { gameScores, gameStatusLabel } from "../game-status"

// The top of the popup: the game being followed, on its teams' colors
export const Scoreboard = ({
  game,
  hideLiveScores,
  title
}: {
  game: any | undefined
  hideLiveScores: boolean
  title: ReactNode
}) => {
  if (!game)
    return (
      <header className="scoreboard">
        <div className="scoreboard-top">{title}</div>
        <p className="muted">Pick a game to follow in the top bar.</p>
      </header>
    )

  const away: string = game.awayTeam.teamTricode
  const home: string = game.homeTeam.teamTricode
  const scores = gameScores(game, hideLiveScores)
  const colors = {
    "--away": NBA_COLORS[away],
    "--home": NBA_COLORS[home]
  } as CSSProperties

  return (
    <header className="scoreboard with-game" style={colors}>
      <div className="scoreboard-top">
        {title}
        <span className="clock">{gameStatusLabel(game, hideLiveScores)}</span>
      </div>
      <div className="matchup">
        <TeamLogo tricode={away} size={56} className="logo" />
        <span className="side">
          {scores && <strong>{scores.away}</strong>}
          {teamName(away)}
        </span>
        <span className="side home">
          {scores && <strong>{scores.home}</strong>}
          {teamName(home)}
        </span>
        <TeamLogo tricode={home} size={56} className="logo" />
      </div>
    </header>
  )
}
