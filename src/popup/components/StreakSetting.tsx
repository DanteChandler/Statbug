import { Segments } from "./Segments"

const options: { label: string; value: "on" | "off" }[] = [
  { label: "On", value: "on" },
  { label: "Off", value: "off" }
]

// Turns the top bar's fire and frost on or off
export const StreakSetting = ({
  enabled,
  onChange
}: {
  enabled: boolean
  onChange: (enabled: boolean) => void
}) => (
  <div className="delay streaks">
    <div className="label">
      Streak effects
      <span className="muted">Fire when hot, frost when cold</span>
    </div>
    <Segments
      label="Streak effects"
      options={options}
      value={enabled ? "on" : "off"}
      onChange={(value) => onChange(value === "on")}
    />
  </div>
)
