/**
 * Friend room codes: six letters and digits people can read out loud or type from a screen (no 0/O,
 * 1/I/L). About a billion codes, so guessing a live room is hopeless. No Zod: the room page checks
 * its URL with this.
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const ROOM_CODE_LENGTH = 6

/** A fresh code from `randomBytes` (crypto.getRandomValues in production). */
export function newRoomCode(randomBytes: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  // 31 letters: reject bytes past the last whole multiple so every letter is equally likely.
  const limit = 256 - (256 % ALPHABET.length)
  let code = ''
  while (code.length < ROOM_CODE_LENGTH) {
    for (const byte of randomBytes(ROOM_CODE_LENGTH * 2)) {
      if (byte < limit && code.length < ROOM_CODE_LENGTH) code += ALPHABET[byte % ALPHABET.length]
    }
  }
  return code
}

/** The code in a link or typed by hand, tidied (upper case, no spaces or dashes), or null if it can't be one. */
export function parseRoomCode(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 20) return null
  const code = value.toUpperCase().replace(/[\s-]/g, '')
  if (code.length !== ROOM_CODE_LENGTH) return null
  for (const char of code) if (!ALPHABET.includes(char)) return null
  return code
}
