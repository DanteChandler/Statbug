import { MAX_DELAY_SECONDS } from "~shared/delay"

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
}) => (
  <div className="delay">
    <label htmlFor="tv-delay">
      TV delay
      <span className="muted">Seconds your stream is behind</span>
    </label>
    <input
      id="tv-delay"
      className="field"
      type="number"
      min={0}
      max={MAX_DELAY_SECONDS}
      value={seconds}
      onChange={(e) => onChange(Number(e.target.value))}
    />
    <button className="button" onClick={onSave}>
      {saved ? "Saved" : "Save"}
    </button>
  </div>
)
