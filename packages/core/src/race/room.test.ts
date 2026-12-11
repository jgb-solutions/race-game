import { describe, expect, test } from 'bun:test'
import {
  BURST_CHARS,
  COUNTDOWN_MS,
  isSpectator,
  join,
  leave,
  MAX_RACERS,
  newRoom,
  parseClientMessage,
  parseServerMessage,
  places,
  MAX_SPECTATORS,
  nextRound,
  progress,
  raceLimitMs,
  rematchAgreed,
  rename,
  start,
  startingName,
  tick,
  upgradeRoom,
  view,
  voteRematch,
} from './room'

const T0 = 1_000_000
const AB = new Set(['a', 'b'])
const step = (round: number, chars: number, hits = chars, misses = 0) => ({ type: 'progress' as const, round, chars, hits, misses })

function racing(kind: 'public' | 'friend' = 'friend', total = 200) {
  const room = newRoom(kind, 'en-test', total)
  join(room, 'a', 'A', T0)
  join(room, 'b', 'B', T0)
  start(room, 'a', T0, AB)
  tick(room, T0 + COUNTDOWN_MS, AB)
  return room
}

describe('joining', () => {
  test('the first human hosts, cars are unique, and the room holds five', () => {
    const room = newRoom('friend', 'x', 100)
    for (let i = 0; i < MAX_RACERS; i++) expect(join(room, `p${i}`, 'P', T0).ok).toBe(true)
    expect(room.hostId).toBe('p0')
    expect(new Set(room.racers.map((r) => r.car)).size).toBe(MAX_RACERS)
    // A sixth visitor watches instead, and is never turned away until the spectators are full too.
    expect(join(room, 'late', 'L', T0)).toEqual({ ok: true, racer: null })
    for (let i = 1; i < MAX_SPECTATORS; i++) expect(join(room, `s${i}`, 'S', T0).ok).toBe(true)
    expect(join(room, 'one-too-many', 'X', T0)).toEqual({ ok: false, code: 'full' })
  })

  test('arriving after the start makes you a spectator, never a racer', () => {
    const room = racing()
    expect(join(room, 'c', 'C', T0)).toEqual({ ok: true, racer: null })
    expect(isSpectator(room, 'c')).toBe(true)
    expect(room.racers.map((r) => r.id)).toEqual(['a', 'b'])
    expect(view(room, T0).spectators).toBe(1)
  })

  test("a spectator's progress never moves a car, and they don't hold up the end", () => {
    const room = racing('friend', 50)
    const at = room.startAt ?? 0
    join(room, 'c', 'C', at)
    expect(progress(room, 'c', step(1, 20), at + 2000)).toBe(false)
    progress(room, 'a', step(1, 50), at + 9000)
    progress(room, 'b', step(1, 50), at + 9500)
    expect(tick(room, at + 9501, new Set(['a', 'b', 'c']))).toBe(true)
    expect(room.phase).toBe('done')
    expect(places(room).has('c')).toBe(false)
  })

  test('a spectator can rename, with a name no racer has', () => {
    const room = newRoom('friend', 'x', 100)
    join(room, 'a', 'Turbo Otter', T0)
    join(room, 'b', 'Comet Lynx', T0)
    start(room, 'a', T0, AB)
    join(room, 'c', 'Rapid Heron', T0)
    expect(rename(room, 'c', 'Turbo Otter')).toBe(true)
    expect(room.spectators[0]?.name).toBe('Turbo Otter 2')
  })

  test('a lane freed in the lobby goes to the first spectator', () => {
    const room = newRoom('friend', 'x', 100)
    for (let i = 0; i < MAX_RACERS; i++) join(room, `p${i}`, 'P', T0)
    join(room, 'w', 'W', T0)
    leave(room, 'p4')
    expect(room.racers.map((r) => r.id)).toContain('w')
    expect(room.spectators).toEqual([])
  })

  test('rooms stored before spectators existed still load', () => {
    const { spectators: _s, votes: _v, ...old } = newRoom('friend', 'x', 100)
    const room = upgradeRoom(old as never)
    expect(room.spectators).toEqual([])
    expect(room.votes).toEqual([])
  })

  test('the host role passes on when the host leaves', () => {
    const room = newRoom('friend', 'x', 100)
    join(room, 'a', 'A', T0)
    join(room, 'b', 'B', T0)
    leave(room, 'a')
    expect(room.hostId).toBe('b')
    expect(room.racers.map((r) => r.id)).toEqual(['b'])
  })
})

describe('starting', () => {
  test('only the host starts a friend room', () => {
    const room = newRoom('friend', 'x', 100)
    join(room, 'a', 'A', T0)
    join(room, 'b', 'B', T0)
    expect(start(room, 'b', T0, AB)).toBe(false)
    expect(start(room, 'a', T0, AB)).toBe(true)
    expect(room.startAt).toBe(T0 + COUNTDOWN_MS)
    expect(room.round).toBe(1)
  })

  test('green at startAt, not before', () => {
    const room = newRoom('public', 'x', 100)
    join(room, 'a', 'A', T0)
    start(room, null, T0, new Set(['a']))
    expect(tick(room, T0 + COUNTDOWN_MS - 1, new Set(['a']))).toBe(false)
    expect(tick(room, T0 + COUNTDOWN_MS, new Set(['a']))).toBe(true)
    expect(room.phase).toBe('racing')
  })

  test('a friend room needs two connected racers', () => {
    const room = newRoom('friend', 'x', 100)
    join(room, 'a', 'A', T0)
    expect(start(room, 'a', T0, new Set(['a']))).toBe(false)
    join(room, 'b', 'B', T0)
    // b's tab closed but the lobby hasn't dropped them yet: still not enough.
    expect(start(room, 'a', T0, new Set(['a']))).toBe(false)
    expect(start(room, 'a', T0, AB)).toBe(true)
  })

  test('a public room starts with one human (the bots race too)', () => {
    const room = newRoom('public', 'x', 100)
    join(room, 'a', 'A', T0)
    expect(start(room, null, T0, new Set(['a']))).toBe(true)
  })

  test('a friend leaving during the countdown sends the room back to the lobby', () => {
    const room = newRoom('friend', 'x', 100)
    join(room, 'a', 'A', T0)
    join(room, 'b', 'B', T0)
    start(room, 'a', T0, AB)
    expect(tick(room, T0 + 1000, new Set(['a']))).toBe(true)
    expect(room).toMatchObject({ phase: 'lobby', startAt: null, hostId: 'a' })
    expect(room.racers.map((r) => r.id)).toEqual(['a'])
  })
})

describe('progress', () => {
  test('is ignored before green and from an old round', () => {
    const room = newRoom('friend', 'x', 100)
    join(room, 'a', 'A', T0)
    join(room, 'b', 'B', T0)
    start(room, 'a', T0, AB)
    expect(progress(room, 'a', step(1, 5), T0 + 100)).toBe(false)
    tick(room, T0 + COUNTDOWN_MS, AB)
    expect(progress(room, 'a', step(0, 5), T0 + COUNTDOWN_MS + 1000)).toBe(false)
  })

  test('never goes back or past the end', () => {
    const room = racing()
    const at = room.startAt ?? 0
    expect(progress(room, 'a', step(1, 20), at + 2000)).toBe(true)
    expect(progress(room, 'a', step(1, 10), at + 3000)).toBe(false)
    expect(progress(room, 'a', step(1, 9999), at + 60_000)).toBe(false)
    expect(room.racers[0]?.chars).toBe(20)
  })

  test('is held to a human pace, with room for a burst', () => {
    const room = racing()
    const at = room.startAt ?? 0
    progress(room, 'a', step(1, 200), at + 1000)
    expect(room.racers[0]?.chars).toBe(25 + BURST_CHARS)
  })

  test('gets one burst allowance per race, not one per message', () => {
    const room = racing('friend', 1000)
    const at = room.startAt ?? 0
    for (let i = 1; i <= 20; i++) progress(room, 'a', step(1, i * BURST_CHARS), at + 1000 + i)
    expect(room.racers[0]?.chars).toBe(25 + BURST_CHARS)
  })

  test('finishing sets the time from the green light', () => {
    const room = racing('friend', 50)
    const at = room.startAt ?? 0
    progress(room, 'a', step(1, 50, 52, 2), at + 12_000)
    expect(room.racers[0]?.finishMs).toBe(12_000)
    expect(room.racers[0]?.misses).toBe(2)
  })
})

describe('the end', () => {
  test('comes when every connected human has finished', () => {
    const room = racing('friend', 50)
    const at = room.startAt ?? 0
    progress(room, 'a', step(1, 50), at + 10_000)
    expect(tick(room, at + 10_001, new Set(['a', 'b']))).toBe(false)
    // b left: no one is still typing.
    expect(tick(room, at + 10_002, new Set(['a']))).toBe(true)
    expect(room.phase).toBe('done')
  })

  test('or at the time limit', () => {
    const room = racing('friend', 50)
    const at = room.startAt ?? 0
    expect(tick(room, at + raceLimitMs(50), new Set(['a', 'b']))).toBe(true)
  })

  test('bots move with time and finish', () => {
    const room = newRoom('public', 'x', 50)
    join(room, 'a', 'A', T0)
    join(room, 'bot', 'Bot', T0, { name: 'rocket', wpm: 100, phase: 0, wobble: 1 })
    expect(room.hostId).toBe('a')
    start(room, null, T0, new Set(['a']))
    const at = T0 + COUNTDOWN_MS
    tick(room, at, new Set(['a']))
    tick(room, at + 60_000, new Set(['a']))
    expect(room.racers[1]?.finishMs).not.toBeNull()
  })

  test('places go by finish time, then by distance', () => {
    const room = racing('friend', 50)
    const at = room.startAt ?? 0
    progress(room, 'b', step(1, 50), at + 9000)
    progress(room, 'a', step(1, 30), at + 9000)
    expect(places(room).get('b')).toBe(1)
    expect(places(room).get('a')).toBe(2)
    const shown = view(room, at + 9000)
    expect(shown.racers.find((r) => r.id === 'b')?.wpm).toBe(67)
    expect(shown.racers.find((r) => r.id === 'a')?.wpm).toBeNull()
  })
})

function finished(total = 50) {
  const room = racing('friend', total)
  tick(room, (room.startAt ?? 0) + raceLimitMs(total), AB)
  return room
}

describe('rematch', () => {
  test("the host's press is enough", () => {
    const room = finished()
    expect(voteRematch(room, 'a')).toBe(true)
    expect(rematchAgreed(room, AB)).toBe(true)
  })

  test("a guest's press waits for everyone, or for the host", () => {
    const room = finished()
    expect(voteRematch(room, 'b')).toBe(true)
    expect(voteRematch(room, 'b')).toBe(false)
    expect(rematchAgreed(room, AB)).toBe(false)
    // The host left: b is everyone still here.
    expect(rematchAgreed(room, new Set(['b']))).toBe(true)
  })

  test('spectators and bots have no vote, and only after the race', () => {
    const room = racing()
    expect(voteRematch(room, 'a')).toBe(false)
    join(room, 'c', 'C', T0)
    tick(room, (room.startAt ?? 0) + raceLimitMs(200), AB)
    expect(voteRematch(room, 'c')).toBe(false)
  })

  test('the next round seats spectators and starts the countdown at once', () => {
    const room = finished()
    join(room, 'c', 'C', T0)
    const here = new Set(['a', 'b', 'c'])
    voteRematch(room, 'a')
    nextRound(room, T0 + 99_000, here, 'en-next', 80)
    expect(room).toMatchObject({ phase: 'countdown', textId: 'en-next', totalChars: 80, startAt: T0 + 99_000 + COUNTDOWN_MS, round: 2 })
    expect(room.racers.map((r) => [r.id, r.chars])).toEqual([
      ['a', 0],
      ['b', 0],
      ['c', 0],
    ])
    expect(room.spectators).toEqual([])
    expect(room.votes).toEqual([])
  })

  test('alone after the race, the next round waits in the lobby for a friend', () => {
    const room = finished()
    voteRematch(room, 'a')
    nextRound(room, T0 + 99_000, new Set(['a']), 'en-next', 80)
    expect(room).toMatchObject({ phase: 'lobby', startAt: null, round: 1 })
    expect(room.racers.map((r) => r.id)).toEqual(['a'])
  })

  test('the room stays full: extra spectators keep watching', () => {
    const room = newRoom('friend', 'x', 50)
    const ids = Array.from({ length: MAX_RACERS }, (_, i) => `p${i}`)
    for (const id of ids) join(room, id, id, T0)
    const all = new Set([...ids, 'w'])
    start(room, 'p0', T0, all)
    join(room, 'w', 'W', T0)
    tick(room, T0 + COUNTDOWN_MS, all)
    tick(room, T0 + COUNTDOWN_MS + raceLimitMs(50), all)
    voteRematch(room, 'p0')
    nextRound(room, T0 + 99_000, all, 'en-next', 80)
    expect(room.racers).toHaveLength(MAX_RACERS)
    expect(room.spectators.map((s) => s.id)).toEqual(['w'])
  })
})

describe('names', () => {
  test('each racer starts with a generated name, never one already taken', () => {
    const room = newRoom('friend', 'x', 100)
    join(
      room,
      'a',
      startingName(room, 'en', () => 0),
      T0,
    )
    const second = startingName(room, 'en', () => 0)
    expect(room.racers[0]?.name).toBe('Turbo Otter')
    expect(second).not.toBe('Turbo Otter')
    expect(second.length).toBeGreaterThan(0)
  })

  test('a friend room takes a free name, trimmed, and makes it unique', () => {
    const room = newRoom('friend', 'x', 100)
    join(room, 'a', 'Turbo Otter', T0)
    join(room, 'b', 'Comet Lynx', T0)
    expect(rename(room, 'a', '  Ana  ')).toBe(true)
    expect(rename(room, 'b', 'ana')).toBe(true)
    expect(room.racers.map((r) => r.name)).toEqual(['Ana', 'ana 2'])
    expect(rename(room, 'a', 'Ana')).toBe(false)
  })

  test('the server refuses bad names whatever the page sent', () => {
    const room = newRoom('friend', 'x', 100)
    join(room, 'a', 'Turbo Otter', T0)
    for (const bad of ['A', 'x'.repeat(21), '<b>hi</b>', 'F.U.C.K', '\u202Eevil', '']) expect(rename(room, 'a', bad)).toBe(false)
    expect(room.racers[0]?.name).toBe('Turbo Otter')
    expect(rename(room, 'nobody', 'Ana')).toBe(false)
  })

  test('a public room only takes generated names', () => {
    const room = newRoom('public', 'x', 100)
    join(room, 'a', 'Turbo Otter', T0)
    expect(rename(room, 'a', 'Ana')).toBe(false)
    expect(rename(room, 'a', 'Sonic Llama')).toBe(true)
  })

  test('names are fixed once the race starts', () => {
    const room = racing()
    expect(rename(room, 'a', 'Ana')).toBe(false)
  })
})

describe('parseClientMessage', () => {
  test('reads the four shapes and nothing else', () => {
    expect(parseClientMessage('{"type":"start"}')).toEqual({ type: 'start' })
    expect(parseClientMessage('{"type":"name","name":"Ana"}')).toEqual({ type: 'name', name: 'Ana' })
    expect(parseClientMessage('{"type":"name","name":3}')).toBeNull()
    expect(parseClientMessage(JSON.stringify({ type: 'name', name: 'x'.repeat(200) }))).toBeNull()
    expect(parseClientMessage('{"type":"progress","round":1,"chars":3,"hits":3,"misses":0}')).toEqual(step(1, 3))
    expect(parseClientMessage('{"type":"progress","round":1,"chars":-3,"hits":3,"misses":0}')).toBeNull()
    expect(parseClientMessage('{"type":"progress","round":1,"chars":1.5,"hits":3,"misses":0}')).toBeNull()
    expect(parseClientMessage('{"type":"kick"}')).toBeNull()
    expect(parseClientMessage('not json')).toBeNull()
    expect(parseClientMessage('x'.repeat(500))).toBeNull()
    expect(parseClientMessage(new ArrayBuffer(4))).toBeNull()
  })
})

describe('parseServerMessage', () => {
  test('keeps what the room sends and drops the rest', () => {
    const room = newRoom('friend', 't1', 10)
    join(room, 'a', '', 0)
    const text = { id: 't1', text: 'hello you', locale: 'en' }
    const msg = { type: 'room', now: 5, you: 'a', room: view(room, 5), text }
    expect(parseServerMessage(JSON.stringify(msg))).toEqual(msg as never)
    expect(parseServerMessage(JSON.stringify({ type: 'cars', now: 1, round: 1, cars: [['a', 3, null]] }))).toEqual({
      type: 'cars',
      now: 1,
      round: 1,
      cars: [['a', 3, null]],
    })
    expect(parseServerMessage(JSON.stringify({ type: 'error', code: 'full' }))).toEqual({ type: 'error', code: 'full' })
    expect(parseServerMessage('{')).toBeNull()
    expect(parseServerMessage(JSON.stringify({ type: 'error', code: 'nope' }))).toBeNull()
    expect(parseServerMessage(JSON.stringify({ type: 'cars', now: 1, round: 1, cars: [[1, 2]] }))).toBeNull()
    expect(parseServerMessage(JSON.stringify({ type: 'room', now: 1, you: 'a', room: { phase: 'x' }, text }))).toBeNull()
    expect(parseServerMessage(42)).toBeNull()
  })
})
