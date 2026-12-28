import { NBA_COLORS } from "~overlay/team-colors"

// One team's half of a game strip
export const TeamStrip = ({
  tricode,
  score,
  lost = false
}: {
  tricode: string
  score?: number
  lost?: boolean
}) => (
  <span
    className="team"
    style={{ backgroundColor: NBA_COLORS[tricode] ?? "#364057" }}>
    <span>{tricode}</span>
    {score !== undefined && (
      <span className={lost ? "score lost" : "score"}>{score}</span>
    )}
  </span>
)
