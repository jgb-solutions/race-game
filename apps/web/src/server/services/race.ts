import type { Locale } from '@race/core/locales'
import { pickText, type RaceText, textsFor } from '@race/core/race/texts'
import type { RaceTextInput } from '@race/core/race/schema'

/**
 * The race feature's server logic. Both doors call it: the website's server functions
 * (src/server/race.ts) and the RPC router for the mobile app (src/server/rpc/router.ts).
 * The passages are a fixed list in packages/core (no database): see docs/TEXTS.md.
 */

/** A passage to race on, picked at random in the language, never the one just raced. */
export function raceText(input: RaceTextInput, random: () => number = Math.random): RaceText {
  return pickText(input.locale, random(), input.avoid)
}

/** Every passage in the language (the same for everyone, so the CDN keeps it). */
export function raceTexts(locale: Locale): RaceText[] {
  return textsFor(locale)
}
