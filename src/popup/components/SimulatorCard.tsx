// Developer-only controls for the offline game simulator
export const SimulatorCard = ({
  running,
  onToggle
}: {
  running: boolean
  onToggle: () => void
}) => (
  <div className="simulator">
    <span className="muted">
      {running ? "Simulator running" : "Simulator"}, LAL @ BOS
    </span>
    <button className="button" onClick={onToggle}>
      {running ? "Stop Simulation" : "Start Simulation"}
    </button>
  </div>
)
