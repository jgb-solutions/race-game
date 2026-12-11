import type { RaceText } from './texts'

/**
 * A passage from `texts`, picked by `random` (0 ≤ random < 1), never `avoid` when there's another,
 * so "Race again" brings a new text. Its own file, with no passage list: the browser picks from the
 * list it downloads (apps/web/src/lib/race-texts.ts) without bundling every passage.
 */
export function pickFrom(texts: readonly RaceText[], random: number, avoid?: string): RaceText {
  const choices = texts.length > 1 ? texts.filter((text) => text.id !== avoid) : texts
  const picked = choices[Math.min(choices.length - 1, Math.floor(random * choices.length))]
  if (!picked) throw new Error('no race texts to pick from')
  return picked
}

/** The longest passage: the one the prerendered page shows, so no other is taller once picked. */
export function longestOf(texts: readonly RaceText[]): RaceText {
  const longest = texts.reduce<RaceText | undefined>((a, b) => (a && a.text.length >= b.text.length ? a : b), undefined)
  if (!longest) throw new Error('no race texts')
  return longest
}

/** A downloaded passage list, checked without Zod (browser code): each entry has the fields we read. */
export function isRaceTextList(value: unknown): value is RaceText[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Record<string, unknown>).id === 'string' &&
        typeof (item as Record<string, unknown>).text === 'string' &&
        typeof (item as Record<string, unknown>).locale === 'string' &&
        ((item as Record<string, unknown>).source === null || typeof (item as Record<string, unknown>).source === 'object'),
    )
  )
}
