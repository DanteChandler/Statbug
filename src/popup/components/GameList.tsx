import { gameScores, gameStatusLabel } from "../game-status"
import { TeamStrip } from "./TeamStrip"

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
            <TeamStrip
              tricode={game.awayTeam.teamTricode}
              score={scores?.away}
              lost={isFinal && !!scores && scores.away < scores.home}
            />
            <TeamStrip
              tricode={game.homeTeam.teamTricode}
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
