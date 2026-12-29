import { currentEspnSeason } from "~shared/settings"
import type { EspnConfig, FourthStatMode } from "~shared/types"

import { Segments } from "./Segments"

const fourthStats: { label: string; value: FourthStatMode }[] = [
  { label: "Fouls", value: "fouls" },
  { label: "Fantasy points", value: "fpts" }
]

// The ESPN team URL and the 4th stat slot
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
}) => (
  <>
    <section className="setting">
      <h2>ESPN team</h2>
      <p className="muted">
        Open your team on ESPN Fantasy and paste its URL here. Statbug uses your
        existing ESPN login to read your roster. Your ESPN data is never sent to
        the developer.
      </p>
      <input
        className="field"
        type="text"
        aria-label="ESPN team URL"
        value={espnLeagueUrl}
        placeholder="Paste your ESPN Fantasy team URL"
        onChange={(e) => onLeagueUrlChange(e.target.value)}
      />
      {espnLeagueUrl.trim() &&
        (espnConfig ? (
          <p className="result">
            {`✓ League ${espnConfig.leagueId}, team ${espnConfig.teamId}, season ${espnConfig.seasonId ?? currentEspnSeason()}`}
          </p>
        ) : (
          <p className="result error">
            Invalid URL: needs leagueId and teamId.
          </p>
        ))}
    </section>
    <section className="setting">
      <h2>Fourth stat in the top bar</h2>
      <p className="muted">Shown after points, rebounds and assists.</p>
      <Segments
        label="Fourth stat"
        options={fourthStats}
        value={fourthStatMode}
        onChange={onFourthStatChange}
      />
    </section>
  </>
)
