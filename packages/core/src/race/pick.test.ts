import { describe, expect, test } from 'bun:test'
import { isRaceTextList, longestOf, pickFrom } from './pick'
import { textsFor } from './texts'

const en = textsFor('en')

describe('pickFrom', () => {
  test('follows random across the list and never returns avoid when there is another', () => {
    expect(pickFrom(en, 0)).toBe(en[0]!)
    expect(pickFrom(en, 0.9999)).toBe(en[en.length - 1]!)
    for (let i = 0; i < 50; i++) expect(pickFrom(en, i / 50, en[0]!.id).id).not.toBe(en[0]!.id)
  })
  test('a one-passage list still answers', () => {
    expect(pickFrom([en[0]!], 0.5, en[0]!.id)).toBe(en[0]!)
  })
})

test('longestOf is the longest passage', () => {
  const longest = longestOf(en)
  expect(en.every((text) => text.text.length <= longest.text.length)).toBe(true)
})

test('isRaceTextList accepts the built lists and refuses anything else', () => {
  expect(isRaceTextList(JSON.parse(JSON.stringify(en)))).toBe(true)
  expect(isRaceTextList([])).toBe(false)
  expect(isRaceTextList({ id: 'x' })).toBe(false)
  expect(isRaceTextList([{ id: 'x', text: 1, locale: 'en', source: null }])).toBe(false)
})
