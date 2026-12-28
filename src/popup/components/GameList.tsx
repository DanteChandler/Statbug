// Today's games, to choose the one the top bar follows
export const GameList = ({
  games,
  loading,
  errorMsg,
  selectedGame,
  onSelect
}: {
  games: any[]
  loading: boolean
  errorMsg: string
  selectedGame: string
  onSelect: (gameId: string) => void
}) => {
  return (
    <>
      <h2
        style={{
          margin: "0 0 15px 0",
          fontSize: "18px",
          color: "white",
          borderBottom: "1px solid #333",
          paddingBottom: "10px"
        }}>
        Live Games
      </h2>
      {loading ? (
        <div style={{ textAlign: "center", color: "#888", marginTop: "20px" }}>
          Loading today's games...
        </div>
      ) : errorMsg ? (
        <div
          style={{ textAlign: "center", color: "#ff4757", marginTop: "20px" }}>
          {errorMsg}
        </div>
      ) : games.length === 0 ? (
        <div style={{ textAlign: "center", color: "#888", marginTop: "20px" }}>
          No games scheduled today.
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            maxHeight: "300px",
            overflowY: "auto"
          }}>
          {games.map((game) => {
            const isSelected = selectedGame === game.gameId
            return (
              <button
                key={game.gameId}
                onClick={() => onSelect(game.gameId)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px",
                  backgroundColor: isSelected
                    ? "rgba(0, 255, 0, 0.1)"
                    : "#1a1a24",
                  border: isSelected
                    ? "2px solid #00ff00"
                    : "2px solid transparent",
                  borderRadius: "8px",
                  color: "white",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}>
                <div
                  style={{
                    display: "flex",
                    gap: "15px",
                    alignItems: "center"
                  }}>
                  <span style={{ fontWeight: "bold", fontSize: "16px" }}>
                    {game.awayTeam.teamTricode}
                  </span>
                  <span style={{ color: "#666", fontSize: "12px" }}>@</span>
                  <span style={{ fontWeight: "bold", fontSize: "16px" }}>
                    {game.homeTeam.teamTricode}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: isSelected ? "#00ff00" : "#888",
                    fontWeight: "bold"
                  }}>
                  {game.gameStatus === 1
                    ? "PRE"
                    : game.gameStatus === 2
                      ? "LIVE"
                      : "FINAL"}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
