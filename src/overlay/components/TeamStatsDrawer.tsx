export const TeamStatsDrawer = ({
  team,
  color
}: {
  team: any
  color: string
}) => {
  const s = team.teamStats
  const rows = [
    { label: "FG", value: `${s.fgm}/${s.fga}` },
    { label: "FG%", value: s.fgPct },
    { label: "3PM", value: `${s.tpm}/${s.tpa}` },
    { label: "3P%", value: s.tpPct },
    { label: "FT", value: `${s.ftm}/${s.fta}` },
    { label: "FT%", value: s.ftPct },
    { label: "REB", value: s.reb },
    { label: "OREB", value: s.oreb },
    { label: "DREB", value: s.dreb },
    { label: "AST", value: s.ast },
    { label: "TOV", value: s.tov },
    { label: "STL", value: s.stl },
    { label: "BLK", value: s.blk },
    { label: "PITP", value: s.pitp },
    { label: "FB PTS", value: s.fastBreak },
    { label: "2nd CH", value: s.secondChance },
    { label: "BENCH", value: s.benchPts }
  ]
  return (
    <div
      style={{
        backgroundColor: `${color}ee`,
        backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.5) 100%)`,
        borderTop: "1px solid rgba(255,255,255,0.12)",
        padding: "10px 10px 8px",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(78px, max-content))",
        justifyContent: "start",
        gap: "5px 14px",
        boxShadow: "0 6px 20px rgba(0,0,0,0.8)"
      }}>
      {rows.map(({ label, value }) => (
        <div
          key={label}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: "5px",
            minWidth: "78px"
          }}>
          <span
            style={{
              fontSize: "11px",
              color: "rgba(255,255,255,0.5)",
              fontWeight: 700
            }}>
            {label}
          </span>
          <span
            style={{
              fontSize: "14px",
              fontWeight: 700,
              color: "white",
              textShadow: "0 1px 3px rgba(0,0,0,0.9)"
            }}>
            {value ?? "-"}
          </span>
        </div>
      ))}
    </div>
  )
}
