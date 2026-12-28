// How far the viewer's stream is behind live
export const TvDelay = ({
  seconds,
  saved,
  onChange,
  onSave
}: {
  seconds: number
  saved: boolean
  onChange: (seconds: number) => void
  onSave: () => void
}) => {
  return (
    <div
      style={{
        backgroundColor: "#1a1a24",
        padding: "12px",
        borderRadius: "8px",
        marginBottom: "16px",
        border: "1px solid #333"
      }}>
      <h3 style={{ margin: "0 0 8px 0", fontSize: "14px", color: "#00ff00" }}>
        ⏱ TV Delay
      </h3>
      <p style={{ fontSize: "11px", color: "#888", margin: "0 0 10px 0" }}>
        How many seconds behind is your TV? Set to 0 for live.
      </p>
      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        <input
          type="number"
          min={0}
          max={120}
          value={seconds}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{
            width: "70px",
            padding: "6px",
            backgroundColor: "#0f0f14",
            color: "white",
            border: "1px solid #444",
            borderRadius: "4px",
            textAlign: "center",
            fontSize: "16px"
          }}
        />
        <span style={{ color: "#888", fontSize: "13px" }}>seconds</span>
        <button
          onClick={onSave}
          style={{
            flex: 1,
            padding: "6px",
            backgroundColor: saved ? "#005500" : "#00ff00",
            color: saved ? "#00ff00" : "black",
            border: "none",
            borderRadius: "4px",
            fontWeight: "bold",
            cursor: "pointer",
            transition: "all 0.3s"
          }}>
          {saved ? "SAVED ✓" : "SET"}
        </button>
      </div>
    </div>
  )
}
