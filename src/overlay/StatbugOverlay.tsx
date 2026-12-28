import FantasySidebar from "~fantasy/FantasySidebar"

import { StatbugBar } from "./StatbugBar"
import { useKeepalive } from "./useKeepalive"

// Both overlays live in the same root container, so both follow it into
// HTML5 fullscreen. The sidebar is a sibling so it renders even when no game
// is selected (the top bar returns null without boxscore data).
export default function StatbugOverlay() {
  useKeepalive()

  return (
    <>
      <StatbugBar />
      <FantasySidebar />
    </>
  )
}
