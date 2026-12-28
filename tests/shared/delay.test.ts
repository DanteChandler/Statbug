import { describe, expect, it } from "vitest"

import { pickDelayed } from "~shared/delay"

const at = (...timestamps: number[]) =>
  timestamps.map((timestamp) => ({ timestamp }))

describe("pickDelayed", () => {
  it("returns null for an empty buffer", () => {
    expect(pickDelayed([], 0, 1000)).toBeNull()
  })

  it("returns the newest entry when there is no delay", () => {
    expect(pickDelayed(at(100, 200, 300), 0, 300)?.timestamp).toBe(300)
  })

  it("picks the newest entry that is at least the delay old", () => {
    expect(pickDelayed(at(100, 200, 300), 150, 400)?.timestamp).toBe(200)
  })

  it("includes an entry exactly as old as the delay", () => {
    expect(pickDelayed(at(100, 200, 300), 100, 300)?.timestamp).toBe(200)
  })

  it("returns null when nothing is old enough yet", () => {
    expect(pickDelayed(at(300, 200, 400), 5000, 1000)).toBeNull()
    expect(pickDelayed(at(100), 100, 199)).toBeNull()
  })

  it("does not depend on buffer order", () => {
    expect(pickDelayed(at(300, 100, 200), 0, 250)?.timestamp).toBe(200)
  })

  it("prefers the later entry when timestamps tie", () => {
    const buffer = [
      { timestamp: 100, id: "first" },
      { timestamp: 100, id: "second" }
    ]
    expect(pickDelayed(buffer, 0, 100)?.id).toBe("second")
  })

  it("does not modify the buffer", () => {
    const buffer = at(300, 100)
    pickDelayed(buffer, 0, 1000)
    expect(buffer).toEqual(at(300, 100))
  })
})
