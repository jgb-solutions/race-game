import { describe, expect, it } from 'bun:test'
import { accuracy, correctPrefix, hasMistake, normalize, splitWords, startTyping, typeInput, wpm } from './typing'

const words = splitWords("It's a big race")

/** Types `values` one after the other, as the input box would change. */
function typeAll(values: string[]) {
  let state = startTyping()
  for (const value of values) state = typeInput(words, state, value)
  return state
}

describe('typing', () => {
  it('splits words with their trailing spaces', () => {
    expect(words).toEqual(["It's ", 'a ', 'big ', 'race'])
  })

  it('treats curly quotes as straight ones', () => {
    expect(normalize('It’s “ok”')).toBe('It\'s "ok"')
    expect(correctPrefix("It's", 'It’s')).toBe(4)
  })

  it('finishes a word only once it is right, space included', () => {
    let state = typeAll(['I', 'It', "It'", "It's"])
    expect(state.wordIndex).toBe(0)
    state = typeInput(words, state, "It's ")
    expect(state).toMatchObject({ wordIndex: 1, input: '', correctChars: 5, hits: 5, misses: 0 })
  })

  it('blocks the word on a mistake until it is fixed, and counts the miss', () => {
    let state = typeAll(["It's ", 'x'])
    expect(hasMistake(words, state)).toBe(true)
    state = typeInput(words, state, 'x ')
    expect(state.wordIndex).toBe(1)
    expect(state.misses).toBe(2)
    state = typeInput(words, state, '')
    state = typeInput(words, state, 'a ')
    expect(state).toMatchObject({ wordIndex: 2, misses: 2, hits: 7 })
    expect(accuracy(state.hits, state.misses)).toBe(78)
  })

  it('finishes the race on the last word, which has no space', () => {
    const state = typeAll(["It's ", 'a ', 'big ', 'rac', 'race'])
    expect(state.finished).toBe(true)
    expect(state.correctChars).toBe("It's a big race".length)
  })

  it('handles a phone keyboard replacing a word at once', () => {
    let state = typeAll(["It's ", 'a ', 'bug'])
    expect(hasMistake(words, state)).toBe(true)
    state = typeInput(words, state, 'big ')
    expect(state.wordIndex).toBe(3)
  })

  it('takes a paste of several words', () => {
    const state = typeAll(["It's a big race"])
    expect(state.finished).toBe(true)
    // Every letter is judged against its own word: a clean burst is 100% accurate.
    expect(state.misses).toBe(0)
    expect(state.hits).toBe("It's a big race".length)
  })

  it('judges a burst past the current word against the next words', () => {
    const state = typeAll(["It's ", 'a bxg'])
    expect(state.wordIndex).toBe(2)
    expect(state.hits).toBe("It's a b".length)
    expect(state.misses).toBe(2)
  })

  it('computes WPM and accuracy', () => {
    expect(wpm(250, 60_000)).toBe(50)
    expect(wpm(10, 0)).toBe(0)
    expect(accuracy(0, 0)).toBe(100)
    expect(accuracy(95, 5)).toBe(95)
  })
})
