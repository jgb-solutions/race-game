import { describe, expect, test } from 'bun:test'
import { newRoomCode, parseRoomCode, ROOM_CODE_LENGTH } from './room-code'

describe('room codes', () => {
  test('are six readable characters', () => {
    for (let i = 0; i < 200; i++) {
      const code = newRoomCode()
      expect(code).toHaveLength(ROOM_CODE_LENGTH)
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]+$/)
      expect(parseRoomCode(code)).toBe(code)
    }
  })

  test('skip bytes that would favour some letters', () => {
    const bytes = [255, 254, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    expect(newRoomCode(() => Uint8Array.from(bytes))).toBe('ABCDEF')
  })

  test('are read loosely and checked strictly', () => {
    expect(parseRoomCode(' ab2-c3d ')).toBe('AB2C3D')
    expect(parseRoomCode('AB0C3D')).toBeNull()
    expect(parseRoomCode('ABC')).toBeNull()
    expect(parseRoomCode(42)).toBeNull()
    expect(parseRoomCode('../../x')).toBeNull()
  })
})
