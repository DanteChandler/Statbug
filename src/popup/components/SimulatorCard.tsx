// Developer-only controls for the offline game simulator
export const SimulatorCard = ({
  running,
  onToggle
}: {
  running: boolean
  onToggle: () => void
}) => {
  return (
    <div
      style={{
        backgroundColor: "#161b22",
        border: running ? "1.5px solid #00ff00" : "1px solid #30363d",
        padding: "12px",
        borderRadius: "8px",
        marginBottom: "16px",
        boxShadow: running ? "0 0 10px rgba(0,255,0,0.15)" : "none"
      }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "8px"
        }}>
        <h3
          style={{
            margin: 0,
            fontSize: "13px",
            color: "#00ff00",
            display: "flex",
            alignItems: "center",
            gap: "5px"
          }}>
          🧪 Game Simulator
        </h3>
        <span
          style={{
            fontSize: "10px",
            color: running ? "#00ff00" : "#888",
            fontWeight: "bold"
          }}>
          {running ? "● LIVE RUNNING" : "STOPPED"}
        </span>
      </div>

      <p
        style={{
          fontSize: "11px",
          color: "#aaa",
          margin: "0 0 10px 0",
          lineHeight: 1.3
        }}>
        Simulates a live 4th quarter (LAL @ BOS) with scoring flashes, rebounds,
        assists, steals, blocks, and foul warnings. In Fantasy or Both mode it
        also feeds the sidebar a mock roster.
      </p>

      <button
        onClick={onToggle}
        style={{
          width: "100%",
          padding: "9px",
          fontSize: "12px",
          fontWeight: "bold",
          backgroundColor: running ? "#ff4757" : "#00ff00",
          color: running ? "white" : "black",
          border: "none",
          borderRadius: "6px",
          cursor: "pointer",
          transition: "all 0.2s"
        }}>
        {running ? "⏹ Stop Simulation" : "▶ Start Simulation (LAL @ BOS)"}
      </button>
    </div>
  )
}
