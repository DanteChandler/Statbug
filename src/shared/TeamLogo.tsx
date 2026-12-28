import { teamLogoUrl } from "~nba/teams"

// Decorative: only use it where the team is also named
export const TeamLogo = ({
  tricode,
  size,
  className
}: {
  tricode: string
  size: number
  className?: string
}) => {
  const url = teamLogoUrl(tricode)
  return (
    <span
      className={className}
      style={{ display: "block", flex: "none", width: size, height: size }}>
      {url && (
        <img
          key={url}
          src={url}
          alt=""
          style={{ display: "block", width: "100%", height: "100%" }}
          // Leave the space empty rather than show a broken image
          onError={(e) => (e.currentTarget.style.visibility = "hidden")}
        />
      )}
    </span>
  )
}
