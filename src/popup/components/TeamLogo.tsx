import { teamLogoUrl } from "~nba/teams"

// Decorative: the team's name is always next to it
export const TeamLogo = ({
  tricode,
  size
}: {
  tricode: string
  size: number
}) => {
  const url = teamLogoUrl(tricode)
  return (
    <span className="logo" style={{ width: size, height: size }}>
      {url && (
        <img
          key={url}
          src={url}
          alt=""
          // Leave the space empty rather than show a broken image
          onError={(e) => (e.currentTarget.style.visibility = "hidden")}
        />
      )}
    </span>
  )
}
