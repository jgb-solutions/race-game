import { describe, expect, it } from 'bun:test'
import { LOCALES } from '../locales'
import { pickText, RACE_TEXTS, textById, textsFor } from './texts'

describe('race texts', () => {
  it('has unique ids, each starting with its language', () => {
    const ids = RACE_TEXTS.map((text) => text.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const text of RACE_TEXTS) expect(text.id.startsWith(`${text.locale}-`)).toBe(true)
  })

  it('has at least six passages in every language', () => {
    for (const locale of LOCALES) expect(textsFor(locale).length).toBeGreaterThanOrEqual(6)
  })

  it('keeps to the writing rules: typeable characters, single spaces, 20 to 80 words', () => {
    for (const { id, text } of RACE_TEXTS) {
      expect({ id, bad: text.match(/[‘’“”–—…«»  \n\t]/g) }).toEqual({ id, bad: null })
      expect({ id, doubleSpace: text.includes('  '), trimmed: text === text.trim() }).toEqual({ id, doubleSpace: false, trimmed: true })
      const words = text.split(' ').length
      expect({ id, ok: words >= 20 && words <= 80 }).toEqual({ id, ok: true })
    }
  })

  it('picks a passage in the language, never the one to avoid', () => {
    for (const random of [0, 0.3, 0.6, 0.999]) {
      const text = pickText('fr', random, 'fr-bread')
      expect(text.locale).toBe('fr')
      expect(text.id).not.toBe('fr-bread')
    }
    expect(textById('es-quijote')?.source?.author).toBe('Miguel de Cervantes')
    expect(textById('nope')).toBeUndefined()
  })
})
