import { NBA_COLORS } from "~overlay/team-colors"

import { gameScores, gameStatusLabel } from "../game-status"

const Team = ({
  team,
  score,
  lost
}: {
  team: any
  score?: number
  lost: boolean
}) => (
  <span
    className="team"
    style={{ backgroundColor: NBA_COLORS[team.teamTricode] ?? "#364057" }}>
    <span>{team.teamTricode}</span>
    {score !== undefined && (
      <span className={lost ? "score lost" : "score"}>{score}</span>
    )}
  </span>
)

// Today's games, to choose the one the top bar follows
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
  return (
    <div className="games">
      {games.map((game) => {
        const scores = gameScores(game, hideLiveScores)
        const isFinal = game.gameStatus === 3
        return (
          <button
            key={game.gameId}
            className="game"
            aria-pressed={selectedGame === game.gameId}
            onClick={() => onSelect(game.gameId)}>
            <Team
              team={game.awayTeam}
              score={scores?.away}
              lost={isFinal && !!scores && scores.away < scores.home}
            />
            <Team
              team={game.homeTeam}
              score={scores?.home}
              lost={isFinal && !!scores && scores.home < scores.away}
            />
            <span
              className={
                game.gameStatus === 2 ? "game-status live" : "game-status"
              }>
              {gameStatusLabel(game, hideLiveScores)}
            </span>
          </button>
        )
      })}
    </div>
  )
}
