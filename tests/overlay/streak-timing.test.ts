import { describe, expect, it } from "vitest"

import { burstStrength, easeStrength } from "~overlay/streaks/timing"

describe("burstStrength", () => {
  it.each([
    [-1, 0],
    [0, 0],
    [175, 0.5],
    [350, 1],
    [899, 1],
    [1550, 0.5],
    [2200, 0],
    [60000, 0]
  ])("%d ms after the milestone", (age, strength) => {
    expect(burstStrength(age)).toBeCloseTo(strength)
  })
})

describe("easeStrength", () => {
  it("reaches the target and stays there", () => {
    let strength = 0
    for (let i = 0; i < 90; i++) strength = easeStrength(strength, 1, 33)
    expect(strength).toBe(1)
    for (let i = 0; i < 90; i++) strength = easeStrength(strength, 0, 33)
    expect(strength).toBe(0)
  })

  it("never overshoots, even after a long pause", () => {
    expect(easeStrength(0, 1, 60000)).toBe(1)
    expect(easeStrength(0.5, 1, -50)).toBe(0.5)
  })
})
