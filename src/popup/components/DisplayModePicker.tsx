import type { DisplayMode } from "~shared/types"

import { Segments } from "./Segments"

const modes: { label: string; value: DisplayMode }[] = [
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
}) => (
  <Segments
    label="Display mode"
    options={modes}
    value={mode}
    onChange={onChange}
  />
)
