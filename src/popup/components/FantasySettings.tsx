import { currentEspnSeason } from "~shared/settings"
import type { EspnConfig, FourthStatMode } from "~shared/types"

const fourthStatButtons: { label: string; value: FourthStatMode }[] = [
  { label: "PF (Fouls)", value: "fouls" },
  { label: "FPTS", value: "fpts" }
]

// The 4th stat slot and the ESPN team URL
export const FantasySettings = ({
  fourthStatMode,
  espnLeagueUrl,
  espnConfig,
  onFourthStatChange,
  onLeagueUrlChange
}: {
  fourthStatMode: FourthStatMode
  espnLeagueUrl: string
  espnConfig: EspnConfig | null
  onFourthStatChange: (mode: FourthStatMode) => void
  onLeagueUrlChange: (url: string) => void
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
        4th Stat Slot
      </h3>
      <div style={{ display: "flex", gap: "6px", marginBottom: "14px" }}>
        {fourthStatButtons.map(({ label, value }) => (
          <button
            key={value}
            onClick={() => onFourthStatChange(value)}
            style={{
              flex: 1,
              padding: "8px 4px",
              fontSize: "12px",
              fontWeight: "bold",
              backgroundColor: fourthStatMode === value ? "#00ff00" : "#0f0f14",
              color: fourthStatMode === value ? "black" : "#888",
              border:
                fourthStatMode === value
                  ? "2px solid #00ff00"
                  : "2px solid #333",
              borderRadius: "6px",
              cursor: "pointer"
            }}>
            {label}
          </button>
        ))}
      </div>
      <h3 style={{ margin: "0 0 8px 0", fontSize: "14px", color: "#00ff00" }}>
        ESPN Fantasy Team
      </h3>
      <p style={{ fontSize: "11px", color: "#888", margin: "0 0 8px 0" }}>
        Adding your team URL lets Statbug use your existing ESPN login to read
        your roster. Your ESPN data is never sent to the developer.
      </p>
      <input
        type="text"
        value={espnLeagueUrl}
        placeholder="Paste your ESPN Fantasy team URL"
        onChange={(e) => onLeagueUrlChange(e.target.value)}
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: "6px",
          backgroundColor: "#0f0f14",
          color: "white",
          border: "1px solid #444",
          borderRadius: "4px",
          fontSize: "11px"
        }}
      />
      {espnLeagueUrl.trim() && (
        <div
          style={{
            marginTop: "6px",
            fontSize: "11px",
            color: espnConfig ? "#00ff00" : "#ff4757"
          }}>
          {espnConfig
            ? `✓ League ${espnConfig.leagueId} · Team ${espnConfig.teamId} · Season ${espnConfig.seasonId ?? currentEspnSeason()}`
            : "Invalid URL: needs leagueId and teamId."}
        </div>
      )}
    </div>
  )
}
