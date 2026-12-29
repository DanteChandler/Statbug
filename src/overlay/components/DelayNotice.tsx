import { PANEL_BACKGROUND, SCOREBOARD_FONT } from "~shared/theme"

// Takes the bar's place until the stats are as old as the viewer's stream
export const DelayNotice = ({ delayMs }: { delayMs: number }) => (
  <div
    // The sidebar measures the bar by this ID and sits below it
    id="statbug-topbar"
    style={{
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      height: "28px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      color: "white",
      backgroundColor: PANEL_BACKGROUND,
      boxShadow: "0 4px 12px rgba(0,0,0,0.7)",
      fontFamily: SCOREBOARD_FONT,
      fontStretch: "87.5%",
      fontSize: "14px",
      zIndex: 2147483647,
      pointerEvents: "none"
    }}>
    <span style={{ fontWeight: 700 }}>Waiting for your TV delay</span>
    <span style={{ color: "rgba(255,255,255,0.65)" }}>
      {`Stats start after ${Math.round(delayMs / 1000)} seconds`}
    </span>
  </div>
)
