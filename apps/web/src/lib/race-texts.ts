import type { Locale } from '@race/core/locales'
import { isRaceTextList, pickFrom } from '@race/core/race/pick'
import type { RaceText } from '@race/core/race/texts'

/** Each language's passage file, named by its content hash (written by scripts/race-texts.ts). */
declare const __RACE_TEXT_FILES__: Record<Locale, string>

const lists = new Map<Locale, Promise<RaceText[]>>()

/**
 * The language's passages, from a static file (no Worker run), downloaded once per page. A failed
 * download isn't kept, so the next call tries again.
 */
export function loadTexts(locale: Locale): Promise<RaceText[]> {
  let list = lists.get(locale)
  if (!list) {
    list = fetch(__RACE_TEXT_FILES__[locale]).then(async (response) => {
      const body: unknown = response.ok ? await response.json() : null
      if (!isRaceTextList(body)) throw new Error(`race texts for ${locale}: ${response.status}`)
      return body
    })
    list.catch(() => lists.delete(locale))
    lists.set(locale, list)
  }
  return list
}

/** A passage in the language, never `avoid` when there's another. */
export async function nextText(locale: Locale, avoid?: string): Promise<RaceText> {
  return pickFrom(await loadTexts(locale), Math.random(), avoid)
}
