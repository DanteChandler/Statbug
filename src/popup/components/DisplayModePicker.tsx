import type { DisplayMode } from "~shared/types"

const modeButtons: { label: string; value: DisplayMode }[] = [
  { label: "Off", value: "off" },
  { label: "Statbug", value: "statbug" },
  { label: "Fantasy", value: "fantasy" },
  { label: "Both", value: "both" }
]

// Turns the overlay off, or picks the bar, the sidebar or both
export const DisplayModePicker = ({
  mode,
  onChange
}: {
  mode: DisplayMode
  onChange: (mode: DisplayMode) => void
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
      <h3 style={{ margin: "0 0 10px 0", fontSize: "14px", color: "#00ff00" }}>
        Display Mode
      </h3>
      <div style={{ display: "flex", gap: "6px" }}>
        {modeButtons.map(({ label, value }) => (
          <button
            key={value}
            onClick={() => onChange(value)}
            style={{
              flex: 1,
              padding: "8px 4px",
              fontSize: "12px",
              fontWeight: "bold",
              backgroundColor: mode === value ? "#00ff00" : "#0f0f14",
              color: mode === value ? "black" : "#888",
              border: mode === value ? "2px solid #00ff00" : "2px solid #333",
              borderRadius: "6px",
              cursor: "pointer",
              transition: "all 0.2s"
            }}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
