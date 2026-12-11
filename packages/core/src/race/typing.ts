/**
 * The typing rules of a race, shared by the website and (later) the mobile app. Pure functions, no
 * Zod and no DOM: the practice page runs them in the browser on every keystroke.
 *
 * The text is split into words; the typist fills one word at a time (the word plus its space, except
 * the last). A wrong letter blocks the word: it can't be finished until the mistake is fixed.
 */

/** Characters that count as the same when typed: curly quotes, dashes and odd spaces. One to one, so lengths never change. */
const SAME: Readonly<Record<string, string>> = {
  '‘': "'",
  '’': "'",
  ʼ: "'",
  '“': '"',
  '”': '"',
  '«': '"',
  '»': '"',
  '–': '-',
  '—': '-',
  ' ': ' ',
  ' ': ' ',
}

/** The text as compared: curly quotes straightened, special spaces made plain (same length). */
export function normalize(text: string): string {
  let out = ''
  for (const char of text) out += SAME[char] ?? char
  return out
}

/** The words to type: each one carries its trailing space, except the last. */
export function splitWords(text: string): string[] {
  const words = text.split(' ').filter(Boolean)
  return words.map((word, i) => (i < words.length - 1 ? `${word} ` : word))
}

/** How many characters a racer types for the whole text: what progress is counted against. */
export function textChars(text: string): number {
  return splitWords(text).reduce((sum, word) => sum + word.length, 0)
}

/** How much of `typed` matches the start of `target` (both normalized). */
export function correctPrefix(target: string, typed: string): number {
  const a = normalize(target)
  const b = normalize(typed)
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

export type TypingState = {
  /** The word being typed (index into the words). Equal to words.length once finished. */
  wordIndex: number
  /** What is in the input box for the current word. */
  input: string
  /** Characters of the whole text typed correctly so far (finished words plus the correct start of the current one). */
  correctChars: number
  /** Letters that went right when typed, and letters that went wrong: accuracy is right / (right + wrong). */
  hits: number
  misses: number
  finished: boolean
}

export function startTyping(): TypingState {
  return { wordIndex: 0, input: '', correctChars: 0, hits: 0, misses: 0, finished: false }
}

/** Characters before word `index`. */
function charsBefore(words: readonly string[], index: number): number {
  let total = 0
  for (let i = 0; i < index; i++) total += words[i]?.length ?? 0
  return total
}

/**
 * The state after the input box changed to `value`. Works from the whole value, not keys, so phone
 * keyboards that replace a word at once (autocorrect, swipe) are handled too. A word is done when
 * its input matches it exactly; anything typed past a finished word flows into the next one.
 */
export function typeInput(words: readonly string[], state: TypingState, value: string): TypingState {
  if (state.finished) return state
  let { wordIndex, hits, misses } = state
  let input = value
  const word = words[wordIndex] ?? ''

  // Count each newly typed letter once, right or wrong, against where it lands: a burst that runs
  // past this word (a paste, a phone keyboard sending words at once) is judged against the next ones.
  if (value.length > state.input.length && value.startsWith(state.input)) {
    let w = wordIndex
    let typed = state.input
    let clean = correctPrefix(word, typed) === typed.length
    for (let i = state.input.length; i < value.length; i++) {
      typed += value[i]
      const target = words[w] ?? ''
      // A letter typed after a mistake is a miss too: the word is already wrong at that point.
      clean = clean && correctPrefix(target, typed) === typed.length
      if (clean) hits++
      else misses++
      if (clean && typed.length === target.length && w < words.length - 1) {
        w++
        typed = ''
      }
    }
  } else if (value !== state.input && !state.input.startsWith(value)) {
    // A replaced word (autocorrect): judge the new value as a whole.
    const right = correctPrefix(word, value)
    hits += right
    misses += value.length - right
  }

  // Finish as many words as the input completes (a paste or a fast phone keyboard can finish several).
  while (wordIndex < words.length) {
    const current = words[wordIndex] ?? ''
    if (normalize(input.slice(0, current.length)) !== normalize(current)) break
    input = input.slice(current.length)
    wordIndex++
  }

  const finished = wordIndex >= words.length
  const current = words[wordIndex] ?? ''
  const correctChars = charsBefore(words, wordIndex) + (finished ? 0 : correctPrefix(current, input))
  return { wordIndex, input: finished ? '' : input, correctChars, hits, misses, finished }
}

/** Whether the current word has a mistake in it (what's typed isn't the start of the word). */
export function hasMistake(words: readonly string[], state: TypingState): boolean {
  const word = words[state.wordIndex] ?? ''
  return correctPrefix(word, state.input) < state.input.length
}

/** Words per minute: five characters make a word. */
export function wpm(chars: number, ms: number): number {
  if (ms <= 0) return 0
  return Math.round(chars / 5 / (ms / 60_000))
}

/** Accuracy as a whole percentage, 100 before anything is typed. */
export function accuracy(hits: number, misses: number): number {
  const total = hits + misses
  return total === 0 ? 100 : Math.round((hits / total) * 100)
}
