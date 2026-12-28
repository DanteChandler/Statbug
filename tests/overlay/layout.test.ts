import { describe, expect, it } from "vitest"

import { getOverlayLayout } from "~overlay/layout"

describe("getOverlayLayout", () => {
  it.each([
    [899, true, false, "FP"],
    [900, true, false, "FPTS"],
    [1299, true, false, "FPTS"],
    [1300, false, true, "FP"],
    [1839, false, true, "FP"],
    [1840, false, false, "FPTS"]
  ])(
    "%dpx: compact %s, tight %s, label %s",
    (width, isCompact, tight, label) => {
      const layout = getOverlayLayout(width)
      expect(layout.isCompact).toBe(isCompact)
      expect(layout.tight).toBe(tight)
      expect(layout.shortLabel("FPTS")).toBe(label)
      expect(layout.shortLabel("BLK")).toBe("BLK")
    }
  )

  it.each([
    [300, "7.2px"],
    [1000, "10px"],
    [1299, "11.5px"]
  ])("clamps compact sizes at %dpx", (width, size) => {
    expect(getOverlayLayout(width).compactPx(10)).toBe(size)
  })

  it.each([
    [1300, "7.2px"],
    [1600, "8.3px"],
    [1920, "10px"]
  ])("scales wide sizes at %dpx", (width, size) => {
    expect(getOverlayLayout(width).wpx(10)).toBe(size)
  })
})
