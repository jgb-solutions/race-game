import type { Locale } from '../locales'

/**
 * Racers' names in friend rooms (ROOM_RULES.names = 'generated-free-with-friends'): a fun generated
 * name to start with, which the racer may change in the lobby. The same checks run in the browser
 * (to say what's wrong at once) and in the room on the server (which never trusts the browser).
 * No Zod and no DOM: the browser imports this file.
 */

export const NAME_MIN = 2
export const NAME_MAX = 20

/** Speedy words that read well before (en) or after (fr, es) an animal, unchanged by gender. */
const PARTS: Record<Locale, { first: readonly string[]; second: readonly string[]; animalFirst: boolean }> = {
  en: {
    first: ['Turbo', 'Rocket', 'Nitro', 'Thunder', 'Comet', 'Zoom', 'Blaze', 'Pixel', 'Tornado', 'Lightning', 'Jet', 'Sonic'],
    second: ['Otter', 'Panda', 'Falcon', 'Gecko', 'Lynx', 'Koala', 'Fox', 'Hare', 'Cheetah', 'Badger', 'Puffin', 'Llama'],
    animalFirst: false,
  },
  fr: {
    first: ['Loutre', 'Panda', 'Faucon', 'Gecko', 'Lynx', 'Koala', 'Renard', 'Lièvre', 'Guépard', 'Blaireau', 'Macareux', 'Lama'],
    second: ['Turbo', 'Fusée', 'Nitro', 'Tonnerre', 'Comète', 'Zoom', 'Éclair', 'Pixel', 'Tornade', 'Express', 'Jet', 'Bolide'],
    animalFirst: true,
  },
  es: {
    first: ['Nutria', 'Panda', 'Halcón', 'Gecko', 'Lince', 'Koala', 'Zorro', 'Liebre', 'Guepardo', 'Tejón', 'Frailecillo', 'Llama'],
    second: ['Turbo', 'Cohete', 'Nitro', 'Trueno', 'Cometa', 'Zoom', 'Rayo', 'Píxel', 'Tornado', 'Exprés', 'Jet', 'Bólido'],
    animalFirst: true,
  },
}

/** A fun name like "Turbo Otter" (or "Loutre Turbo"), from two random numbers in [0, 1). */
export function generateName(locale: Locale, a: number = Math.random(), b: number = Math.random()): string {
  const { first, second } = PARTS[locale] ?? PARTS.en
  const pick = (list: readonly string[], r: number) => list[Math.min(list.length - 1, Math.floor(r * list.length))]!
  return `${pick(first, a)} ${pick(second, b)}`
}

/** Every name generateName can make, in any language: a public room accepts only these. */
const GENERATED = new Set(Object.values(PARTS).flatMap(({ first, second }) => first.flatMap((a) => second.map((b) => `${a} ${b}`))))

export function isGeneratedName(name: string): boolean {
  return GENERATED.has(name)
}

/**
 * Words no racer may be called, matched as whole words after folding (case, accents and look-alike
 * digits: "Sh1t" is "shit"), in the three languages we speak. Short and plain on purpose: it stops
 * the obvious, and friends racing friends do the rest.
 */
const BLOCKED_WORDS = new Set([
  // English
  'ass',
  'asshole',
  'bastard',
  'bitch',
  'bollocks',
  'cock',
  'cunt',
  'dick',
  'fag',
  'faggot',
  'fuck',
  'fucker',
  'fucking',
  'motherfucker',
  'nazi',
  'nigga',
  'nigger',
  'piss',
  'porn',
  'pussy',
  'rape',
  'rapist',
  'retard',
  'shit',
  'slut',
  'twat',
  'whore',
  'wanker',
  'hitler',
  'kkk',
  'sex',
  // French
  'bite',
  'bougnoule',
  'connard',
  'connasse',
  'conne',
  'encule',
  'enculer',
  'merde',
  'negre',
  'pd',
  'pede',
  'putain',
  'pute',
  'salope',
  'nique',
  'niquer',
  'tapette',
  'batard',
  // Spanish
  'cabron',
  'chinga',
  'chingar',
  'cono',
  'culero',
  'joder',
  'jodido',
  'marica',
  'maricon',
  'mierda',
  'pendejo',
  'polla',
  'puta',
  'puto',
  'verga',
  'zorra',
  'gilipollas',
  'malparido',
])

/** Long words caught even inside another word ("xxfuckxx"), where no clean word could hide them. */
const BLOCKED_INSIDE = ['fuck', 'nigger', 'nigga', 'faggot', 'whore', 'hitler', 'salope', 'encule', 'maricon', 'gilipollas']

const LOOK_ALIKES: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' }

/** Lower case, no accents, look-alike digits read as letters. */
function fold(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[013457@$!]/g, (c) => LOOK_ALIKES[c] ?? c)
}

export function isBlocked(name: string): boolean {
  const folded = fold(name)
  const words = folded.split(/[^a-z]+/).filter(Boolean)
  if (words.some((w) => BLOCKED_WORDS.has(w))) return true
  // Letters only, so "f.u.c.k" and "f u c k" are caught too.
  const squashed = words.join('')
  if (BLOCKED_WORDS.has(squashed)) return true
  return BLOCKED_INSIDE.some((w) => squashed.includes(w))
}

/** Letters, marks, digits, spaces and a little punctuation: no emoji, no symbols, no control characters. */
const ALLOWED = /^[\p{L}\p{M}\p{N} .'_-]+$/u

export type NameProblem = 'short' | 'long' | 'characters' | 'blocked'

/**
 * A name as typed, made tidy (trimmed, inner spaces collapsed) and checked. The length counts what a
 * person sees (code points), so "Éclair" is 6 whatever its encoding.
 */
export function checkName(raw: string): { ok: true; name: string } | { ok: false; problem: NameProblem } {
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim()
  const length = [...name].length
  if (length < NAME_MIN) return { ok: false, problem: 'short' }
  if (length > NAME_MAX) return { ok: false, problem: 'long' }
  if (!ALLOWED.test(name)) return { ok: false, problem: 'characters' }
  if (isBlocked(name)) return { ok: false, problem: 'blocked' }
  return { ok: true, name }
}

/**
 * `name`, or "name 2", "name 3"… when another racer already has it (case and accents aside), cut so
 * the number still fits in NAME_MAX.
 */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((n) => fold(n)))
  if (!used.has(fold(name))) return name
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`
    const base = [...name]
      .slice(0, NAME_MAX - suffix.length)
      .join('')
      .trimEnd()
    const candidate = base + suffix
    if (!used.has(fold(candidate))) return candidate
  }
}
