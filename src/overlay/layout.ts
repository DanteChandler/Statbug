// Sizing for the top bar's compact and wide layouts
export const getOverlayLayout = (windowWidth: number) => {
  // Compact mode kicks in below 1300px — switches to vertical card layout
  const isCompact = windowWidth < 1300
  const compactScale = isCompact
    ? Math.max(0.72, Math.min(1.15, windowWidth / 1000))
    : 1
  const compactPx = (value: number) =>
    `${Number((value * compactScale).toFixed(1))}px`

  // Wide layout: the 10 cards share the window equally, so the text column
  // is roughly (window / 10) minus accent bar, headshot, chevron and padding.
  // When it gets narrow, use short labels and scale the fonts down.
  const wideTextColWidth = windowWidth / 10 - 3 - 55 - 14 - 8
  const tight = !isCompact && wideTextColWidth < 104
  const wideScale = tight
    ? Math.max(0.72, Math.min(1, wideTextColWidth / 96))
    : 1
  const wpx = (value: number) => `${Number((value * wideScale).toFixed(1))}px`
  // "FPTS" is the only 4th-slot label longer than 3 characters
  const shortLabel = (label: string) =>
    label === "FPTS" && (tight || (isCompact && windowWidth < 900))
      ? "FP"
      : label

  return { isCompact, compactPx, tight, wideScale, wpx, shortLabel }
}
