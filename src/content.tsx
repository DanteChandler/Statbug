import type { PlasmoCSConfig, PlasmoGetRootContainer } from "plasmo"

import StatbugOverlay from "~overlay/StatbugOverlay"

// Inject on regular websites so Statbug can overlay whichever streaming tab is selected.
export const config: PlasmoCSConfig = {
  matches: ["<all_urls>"]
}

// Set up a custom root container for the React tree.
// Ensures the overlay stays visible even when the NBA video player goes fullscreen.
export const getRootContainer: PlasmoGetRootContainer = async () => {
  const root = document.createElement("div")
  root.id = "statbug-permanent-root"
  document.body.appendChild(root)
  const handleFullscreen = () => {
    const fsElement =
      document.fullscreenElement || (document as any).webkitFullscreenElement
    if (fsElement) fsElement.appendChild(root)
    else document.body.appendChild(root)
  }
  document.addEventListener("fullscreenchange", handleFullscreen)
  document.addEventListener("webkitfullscreenchange", handleFullscreen)
  return root
}

export default StatbugOverlay
