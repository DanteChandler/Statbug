// First names that ESPN and NBA.com may write differently, where neither is
// the start of the other. ("Cam" / "Cameron" needs no entry.) All lowercase,
// without punctuation, as normalizePlayerName returns them.

// Common short forms, for any player
const SHORT_FORMS: [string, string][] = [
  ["mike", "michael"],
  ["nate", "nathan"],
  ["nate", "nathaniel"],
  ["nick", "nicholas"]
]

// Nicknames of one player: [nickname, first name, surname]
const PLAYER_NICKNAMES: [string, string, string][] = [
  ["bones", "nahshon", "hyland"],
  ["bub", "carlton", "carrington"],
  ["gg", "gregory", "jackson"],
  ["moe", "moritz", "wagner"]
]

const isPair = (a: string, b: string, x: string, y: string) =>
  (a === x && b === y) || (a === y && b === x)

/**
 * Whether two first names can belong to the same player with this surname:
 * one is the start of the other, or they are a known nickname pair.
 */
export const isSameFirstName = (a: string, b: string, surname: string) => {
  if (!a || !b) return false
  return (
    a.startsWith(b) ||
    b.startsWith(a) ||
    SHORT_FORMS.some(([x, y]) => isPair(a, b, x, y)) ||
    PLAYER_NICKNAMES.some(
      ([x, y, last]) => last === surname && isPair(a, b, x, y)
    )
  )
}
