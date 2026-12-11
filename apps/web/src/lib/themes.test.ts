import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { THEME_PAGE_COLORS, THEMES } from './themes'

/**
 * Every theme keeps the typing passage at 7:1 or more (WCAG AAA), and its buttons and body text
 * readable. The colours come straight from globals.css: the @theme defaults, then each
 * [data-theme] block's overrides.
 */
const css = readFileSync(new URL('../styles/globals.css', import.meta.url), 'utf8')

function vars(block: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [, name, value] of block.matchAll(/--color-([a-z0-9-]+):\s*([^;]+);/g)) out[name!] = value!.trim()
  return out
}

const defaults = vars(/@theme \{([\s\S]*?)\n\}/.exec(css)![1]!)
const palette = (theme: string) => {
  const block = new RegExp(`\\[data-theme='${theme}'\\] \\{([\\s\\S]*?)\\n\\}`).exec(css)
  return { ...defaults, ...(block ? vars(block[1]!) : {}) }
}

function luminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!match) throw new Error(`Not a 6-digit hex colour: ${hex}`)
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(match[1]!.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

const AAA: [string, string][] = [
  ['passage-text', 'passage-bg'],
  ['passage-done', 'passage-bg'],
  ['passage-current-text', 'passage-current-bg'],
  ['passage-wrong-text', 'passage-wrong-bg'],
  ['text', 'page'],
  ['text', 'surface'],
  ['text', 'field'],
]
const AA: [string, string][] = [
  ['brand-ink', 'brand'],
  ['brand-text', 'surface'],
  ['brand-text', 'page'],
  ['muted', 'surface'],
  ['muted', 'page'],
  ['muted', 'field'], // also disabled buttons (.btn:disabled: muted text on the field colour)
  ['ink', 'sun'],
  ['ink', 'car-rookie'],
  ['ink', 'car-cruiser'],
  ['ink', 'car-rocket'],
  ['ink', 'car-ghost'],
  // Ink icons and pills on fills: badge tiles, the "Coming soon" pill, footer tags, feature badges.
  ['ink', 'chip'],
  ['ink', 'accent-1'],
  ['ink', 'accent-2'],
  ['ink', 'accent-3'],
]

/** Icons, borders, focus rings and cars: non-text UI needs 3:1 against what it sits on (WCAG 1.4.11). */
const NON_TEXT: [string, string][] = [
  ['edge', 'page'],
  ['edge', 'surface'],
  ['edge', 'field'],
  ['focus', 'page'],
  ['focus', 'surface'],
  ['brand', 'page'],
  ['brand', 'surface'],
  ['danger', 'surface'],
  ['success', 'surface'],
  ['car-you', 'asphalt'],
  ['car-rookie', 'asphalt'],
  ['car-cruiser', 'asphalt'],
  ['car-rocket', 'asphalt'],
  ['car-ghost', 'asphalt'],
  ['passage-wrong-line', 'passage-bg'],
]

describe.each([...THEMES])('theme %s', (theme) => {
  const colors = palette(theme)
  test.each(AAA)('%s on %s is AAA (7:1)', (fg, bg) => {
    expect(contrast(colors[fg]!, colors[bg]!)).toBeGreaterThanOrEqual(7)
  })
  test.each(AA)('%s on %s is AA (4.5:1)', (fg, bg) => {
    expect(contrast(colors[fg]!, colors[bg]!)).toBeGreaterThanOrEqual(4.5)
  })
  test.each(NON_TEXT)('%s on %s is 3:1 (non-text)', (fg, bg) => {
    expect(contrast(colors[fg]!, colors[bg]!)).toBeGreaterThanOrEqual(3)
  })
  test('the browser bar colour is the page colour', () => {
    expect(THEME_PAGE_COLORS[theme]).toBe(colors.page!)
  })
  test('the passage stands apart from the page', () => {
    // Typed, current and upcoming words differ from each other, not only from the panel.
    expect(colors['passage-done']).not.toBe(colors['passage-text'])
    expect(contrast(colors['passage-current-bg']!, colors['passage-bg']!)).toBeGreaterThanOrEqual(3)
  })
})

test('the paddock block repeats the defaults, so its swatch shows the real colours', () => {
  const block = /\[data-theme='paddock'\] \{([\s\S]*?)\n\}/.exec(css)
  expect(block).not.toBeNull()
  for (const [name, value] of Object.entries(vars(block![1]!))) expect(value).toBe(defaults[name]!)
})
