import { teamName } from "~nba/teams"
import { TeamLogo } from "~shared/TeamLogo"

import { gameScores, gameStatusLabel } from "../game-status"

const TeamRow = ({
  tricode,
  score,
  lost
}: {
  tricode: string
  score?: number
  lost: boolean
}) => (
  <span className={lost ? "team lost" : "team"}>
    <TeamLogo tricode={tricode} size={24} />
    <span>{teamName(tricode)}</span>
    {score !== undefined && <span className="score">{score}</span>}
  </span>
)

// Today's other games, to choose the one the top bar follows
export const GameList = ({
  games,
  loading,
  errorMsg,
  selectedGame,
  hideLiveScores,
  onSelect
}: {
  games: any[]
  loading: boolean
  errorMsg: string
  selectedGame: string
  hideLiveScores: boolean
  onSelect: (gameId: string) => void
}) => {
  if (loading) return <p className="muted">Loading today's games...</p>
  if (errorMsg) return <p className="error">{errorMsg}</p>
  if (games.length === 0)
    return <p className="muted">No games scheduled today.</p>

  // The selected game is already on the scoreboard above
  const others = games.filter((game) => game.gameId !== selectedGame)
  if (others.length === 0) return <p className="muted">No other games today.</p>
  return (
    <div className="games">
      {others.map((game) => {
        const scores = gameScores(game, hideLiveScores)
        const isFinal = game.gameStatus === 3
        return (
          <button
            key={game.gameId}
            className="game"
            onClick={() => onSelect(game.gameId)}>
            <span>
              <TeamRow
                tricode={game.awayTeam.teamTricode}
                score={scores?.away}
                lost={isFinal && !!scores && scores.away < scores.home}
              />
              <TeamRow
                tricode={game.homeTeam.teamTricode}
                score={scores?.home}
                lost={isFinal && !!scores && scores.home < scores.away}
              />
            </span>
            <span className={game.gameStatus === 2 ? "status live" : "status"}>
              {gameStatusLabel(game, hideLiveScores)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
