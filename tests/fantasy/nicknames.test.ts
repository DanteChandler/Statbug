import { describe, expect, it } from "vitest"

import { isSameFirstName } from "~fantasy/nicknames"

describe("isSameFirstName", () => {
  it.each([
    ["cam", "cameron", "johnson"],
    ["alex", "alexandre", "sarr"],
    ["michael", "mike", "conley"],
    ["nate", "nathaniel", "smith"],
    ["bub", "carlton", "carrington"],
    ["moe", "moritz", "wagner"]
  ])("%s and %s %s, in either order", (a, b, surname) => {
    expect(isSameFirstName(a, b, surname)).toBe(true)
    expect(isSameFirstName(b, a, surname)).toBe(true)
  })

  it.each([
    ["jalen", "jaylin", "williams"],
    ["franz", "moritz", "wagner"],
    ["bub", "carlton", "smith"],
    ["", "carlton", "carrington"]
  ])("not %j and %j %s", (a, b, surname) => {
    expect(isSameFirstName(a, b, surname)).toBe(false)
  })
})
