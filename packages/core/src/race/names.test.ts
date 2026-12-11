import { describe, expect, test } from 'bun:test'
import { checkName, generateName, isBlocked, NAME_MAX, uniqueName } from './names'

describe('generateName', () => {
  test('makes two words in each language, always a clean name', () => {
    for (const locale of ['en', 'fr', 'es'] as const) {
      for (let a = 0; a < 1; a += 0.05) {
        for (let b = 0; b < 1; b += 0.05) {
          const name = generateName(locale, a, b)
          expect(name.split(' ')).toHaveLength(2)
          expect(checkName(name)).toEqual({ ok: true, name })
        }
      }
    }
  })
  test('puts the animal first in French and Spanish', () => {
    expect(generateName('en', 0, 0)).toBe('Turbo Otter')
    expect(generateName('fr', 0, 0)).toBe('Loutre Turbo')
    expect(generateName('es', 0, 0)).toBe('Nutria Turbo')
  })
  test('copes with a random number of exactly 1', () => {
    expect(generateName('en', 1, 1)).toBe('Sonic Llama')
  })
})

describe('checkName', () => {
  test('trims and collapses spaces', () => {
    expect(checkName('  Ana   María  ')).toEqual({ ok: true, name: 'Ana María' })
  })
  test('needs 2 to 20 characters, counted as people see them', () => {
    expect(checkName('A')).toEqual({ ok: false, problem: 'short' })
    expect(checkName('   ')).toEqual({ ok: false, problem: 'short' })
    expect(checkName('Jo')).toEqual({ ok: true, name: 'Jo' })
    expect(checkName('É'.repeat(NAME_MAX))).toEqual({ ok: true, name: 'É'.repeat(NAME_MAX) })
    expect(checkName('a'.repeat(NAME_MAX + 1))).toEqual({ ok: false, problem: 'long' })
  })
  test('refuses markup, emoji and control characters', () => {
    for (const bad of ['<b>Jo</b>', 'Jo🚗', 'Jo\u0000x', 'Jo‮x', 'a&b', 'x"y']) {
      expect(checkName(bad)).toEqual({ ok: false, problem: 'characters' })
    }
  })
  test('keeps accents and a little punctuation', () => {
    for (const ok of ["O'Brien", 'Jean-Luc', 'Zoë_2', 'Dr. Speed', 'Ñandú']) expect(checkName(ok).ok).toBe(true)
  })
  test('refuses rude words in the three languages', () => {
    for (const bad of ['Shit Head', 'SH1T', 'f.u.c.k', 'xxFUCKxx', 'Putain', 'Pendejo', 'mierda 9', 'Encule', 'Cabrón']) {
      expect(checkName(bad)).toEqual({ ok: false, problem: 'blocked' })
    }
  })
  test('lets innocent names through (no Scunthorpe problem for short words)', () => {
    for (const ok of ['Scunthorpe', 'Cassie', 'Dickens', 'Classic', 'Bass Lynx', 'Puttering', 'Sextant']) {
      expect(isBlocked(ok)).toBe(false)
    }
  })
})

describe('uniqueName', () => {
  test('keeps a free name', () => {
    expect(uniqueName('Turbo Otter', ['Nitro Fox'])).toBe('Turbo Otter')
  })
  test('adds a number when taken, case and accents aside', () => {
    expect(uniqueName('Turbo Otter', ['turbo otter'])).toBe('Turbo Otter 2')
    expect(uniqueName('Zoe', ['Zoë', 'Zoe 2'])).toBe('Zoe 3')
  })
  test('stays within the length limit', () => {
    const long = 'a'.repeat(NAME_MAX)
    const next = uniqueName(long, [long])
    expect([...next].length).toBeLessThanOrEqual(NAME_MAX)
    expect(next.endsWith(' 2')).toBe(true)
  })
})
