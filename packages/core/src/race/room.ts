import type { Locale } from '../locales'
import { type Bot, botChars } from './ghosts'
import { checkName, generateName, isGeneratedName, NAME_MAX, uniqueName } from './names'
import { ROOM_RULES } from './room-rules'
import type { RaceText } from './texts'

/**
 * A live race room: up to five racers on one passage, run by the server (a Durable Object) and
 * shown by every racer's browser. Pure functions of the room and the time, so the rules are tested
 * here and the server only stores the room and passes messages. No Zod and no DOM: the browser
 * imports the message types and the timing constants.
 *
 * The server is the judge. Each racer sends how far they are; the server keeps it only when it is
 * possible (never back, never past the end, never faster than any human types), times the finish
 * on its own clock and decides the places.
 */

export const MAX_RACERS = 5

/** A friend race needs this many people in it: the point of a room is racing someone. */
export const MIN_RACERS = 2

/** People watching a room they couldn't race in (it was under way, or full); more are turned away. */
export const MAX_SPECTATORS = 20

/** From "Start" to green: a second for every racer to get the message, then "3", "2", "1", a second each. */
export const COUNTDOWN_MS = 4000

/** Each step of the countdown ("3", "2", "1") and its red light. */
export const COUNT_STEP_MS = 1000

/** Faster than any human burst: 300 WPM is 25 characters a second. */
export const MAX_CHARS_PER_SECOND = 25

/**
 * Characters a racer may get ahead of that pace at once: a phone keyboard can send a whole word
 * (or a few) in one go, and messages bunch up on a slow network.
 */
export const BURST_CHARS = 30

/** A race ends when everyone has finished, or at this limit: the slowest typist gets 15 WPM's worth of time. */
export function raceLimitMs(totalChars: number): number {
  return Math.max(90_000, Math.round((totalChars / 5 / 15) * 60_000))
}

export type RoomKind = 'public' | 'friend'
export type Phase = 'lobby' | 'countdown' | 'racing' | 'done'

export type Racer = {
  id: string
  name: string
  /** Paint index (0 to 4), unique in the room. */
  car: number
  /** Characters typed correctly, as the server accepted them. */
  chars: number
  hits: number
  misses: number
  /** When the racer reached the end, from the green light, by the server's clock. */
  finishMs: number | null
  /** Set for a bot filling an empty lane; its progress is a function of time. */
  bot?: Bot
}

/** Someone watching: in a race already under way, or a full room. They race in the next round if there's a lane. */
export type Spectator = { id: string; name: string }

export type Room = {
  kind: RoomKind
  /** The passage, by id (packages/core/src/race/texts.ts), and its length. */
  textId: string
  totalChars: number
  phase: Phase
  /** The green light, by the server's clock; null in the lobby. */
  startAt: number | null
  /** Who may press Start and Rematch in a friend room: the first to join, then the next in line. */
  hostId: string | null
  racers: Racer[]
  /** Counts the races run in this room, so a late message from the last race is ignored. */
  round: number
  /** Watching, not racing: never a lane, a place or a vote. (Missing in rooms stored before spectators.) */
  spectators: Spectator[]
  /** On the results: the racers who pressed Rematch. */
  votes: string[]
}

/** What a browser sends. */
export type ClientMessage =
  | { type: 'start' }
  | { type: 'progress'; round: number; chars: number; hits: number; misses: number }
  | { type: 'rematch' }
  | { type: 'name'; name: string }

/** One car, as the browsers see it. */
export type RacerView = Pick<Racer, 'id' | 'name' | 'car' | 'chars' | 'finishMs'> & {
  bot: boolean
  /** Speed and accuracy, sent once the racer has finished (or the race is over). */
  wpm: number | null
  accuracy: number | null
  place: number | null
}

export type RoomView = Pick<Room, 'kind' | 'textId' | 'totalChars' | 'phase' | 'startAt' | 'hostId' | 'round' | 'votes'> & {
  racers: RacerView[]
  /** How many people are watching (their names stay with them). */
  spectators: number
}

/**
 * What the server sends. `now` is its clock, so a browser can line up the countdown with it. The
 * room message carries the passage, so a racer's browser never needs the whole list of texts.
 */
export type ServerMessage =
  | { type: 'room'; now: number; you: string; room: RoomView; text: RaceText }
  | { type: 'cars'; now: number; round: number; cars: [id: string, chars: number, finishMs: number | null][] }
  | { type: 'error'; code: 'full' | 'gone' }

export function newRoom(kind: RoomKind, textId: string, totalChars: number): Room {
  return { kind, textId, totalChars, phase: 'lobby', startAt: null, hostId: null, racers: [], round: 0, spectators: [], votes: [] }
}

/** Fills in what a room stored by an older version lacks. */
export function upgradeRoom(room: Room): Room {
  room.spectators ??= []
  room.votes ??= []
  return room
}

/** The first paint no one in the room has. */
function freeCar(room: Room): number {
  const taken = new Set(room.racers.map((r) => r.car))
  for (let car = 0; car < MAX_RACERS; car++) if (!taken.has(car)) return car
  return 0
}

export type JoinResult = { ok: true; racer: Racer | null } | { ok: false; code: 'full' }

/**
 * The name a new racer starts with: none under the 'car' rule (the page shows "Racer 3"),
 * otherwise a fun generated one no one else in the room has. The browser then sends the name
 * saved on the device, if any.
 */
export function startingName(room: Room, locale: Locale = 'en', rand: () => number = Math.random): string {
  if (ROOM_RULES.names === 'car') return ''
  const taken = [...room.racers, ...room.spectators].map((r) => r.name)
  for (let i = 0; i < 5; i++) {
    const name = generateName(locale, rand(), rand())
    if (!taken.includes(name)) return name
  }
  return uniqueName(generateName(locale, rand(), rand()), taken)
}

/** Whether racers may type their own name in this room, or only pick generated ones. */
export function freeNames(kind: RoomKind): boolean {
  return ROOM_RULES.names === 'free' || (ROOM_RULES.names === 'generated-free-with-friends' && kind === 'friend')
}

/**
 * A racer picks a name: in the lobby, or while watching (it's theirs when they get a lane). The
 * server checks it again whatever the browser did: the length, the characters and the word filter,
 * then only generated names where free text isn't allowed, then " 2" if someone else has it. True
 * when it changed.
 */
export function rename(room: Room, id: string, raw: string): boolean {
  if (ROOM_RULES.names === 'car') return false
  const racer = room.phase === 'lobby' ? room.racers.find((r) => r.id === id && !r.bot) : undefined
  const who = racer ?? room.spectators.find((s) => s.id === id)
  const checked = checkName(raw)
  if (!who || !checked.ok) return false
  if (!freeNames(room.kind) && !isGeneratedName(checked.name)) return false
  const name = uniqueName(
    checked.name,
    [...room.racers, ...room.spectators].filter((r) => r.id !== id).map((r) => r.name),
  )
  if (name === who.name) return false
  who.name = name
  return true
}

function addRacer(room: Room, id: string, name: string, bot?: Bot): Racer {
  const racer: Racer = { id, name, car: freeCar(room), chars: 0, hits: 0, misses: 0, finishMs: null, ...(bot && { bot }) }
  room.racers.push(racer)
  if (!bot && room.hostId === null) room.hostId = id
  return racer
}

/**
 * Someone arrives. In the lobby with a free lane they race; otherwise (the race is under way, or
 * the room is full) they watch, and race in the next round if a lane is free. `racer` is null for
 * a spectator. Only a crowd of spectators is turned away.
 */
export function join(room: Room, id: string, name: string, now: number, bot?: Bot): JoinResult {
  if (room.phase === 'lobby' && room.racers.length < MAX_RACERS) return { ok: true, racer: addRacer(room, id, name, bot) }
  if (bot || room.spectators.length >= MAX_SPECTATORS) return { ok: false, code: 'full' }
  room.spectators.push({ id, name })
  return { ok: true, racer: null }
}

export function isSpectator(room: Room, id: string): boolean {
  return room.spectators.some((s) => s.id === id)
}

/**
 * Someone left. In the lobby the lane frees up (and goes to the first spectator waiting for one);
 * during a race the car stays where it stopped, so the others still see it. The host role passes
 * to the next human in line.
 */
export function leave(room: Room, id: string): void {
  room.spectators = room.spectators.filter((s) => s.id !== id)
  room.votes = room.votes.filter((v) => v !== id)
  if (room.phase === 'lobby') {
    room.racers = room.racers.filter((r) => r.id !== id)
    seatSpectators(room)
  }
  if (room.hostId === id) room.hostId = room.racers.find((r) => !r.bot && r.id !== id)?.id ?? null
}

/** Spectators take the free lanes, first come first served. */
function seatSpectators(room: Room): void {
  while (room.racers.length < MAX_RACERS && room.spectators.length > 0) {
    const next = room.spectators.shift()
    if (!next) break
    addRacer(
      room,
      next.id,
      uniqueName(
        next.name,
        room.racers.map((r) => r.name),
      ),
    )
  }
}

export function humans(room: Room): Racer[] {
  return room.racers.filter((r) => !r.bot)
}

/** The humans racing whose sockets are still open. */
function here(room: Room, connected: ReadonlySet<string>): Racer[] {
  return humans(room).filter((r) => connected.has(r.id))
}

/** Whether a friend room has enough people to race: two, both still connected. */
export function enoughRacers(room: Room, connected: ReadonlySet<string>): boolean {
  return room.kind !== 'friend' || here(room, connected).length >= MIN_RACERS
}

/**
 * Starts the countdown. In a friend room only the host may, and only with a friend in the room;
 * the server starts public rooms itself.
 */
export function start(room: Room, byId: string | null, now: number, connected: ReadonlySet<string>): boolean {
  if (room.phase !== 'lobby' || here(room, connected).length === 0 || !enoughRacers(room, connected)) return false
  if (room.kind === 'friend' && ROOM_RULES.friendStart === 'host' && byId !== room.hostId) return false
  room.votes = []
  room.phase = 'countdown'
  room.startAt = now + COUNTDOWN_MS
  room.round++
  return true
}

const isCount = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max

/**
 * Takes a racer's progress, kept only as far as it is possible: never back, never past the end,
 * never ahead of MAX_CHARS_PER_SECOND since the last accepted step (plus BURST_CHARS). A racer who
 * types faster than that is held back, not thrown out. Returns whether anything changed.
 */
export function progress(room: Room, id: string, msg: Extract<ClientMessage, { type: 'progress' }>, now: number): boolean {
  if (room.phase !== 'racing' || room.startAt === null || msg.round !== room.round) return false
  const racer = room.racers.find((r) => r.id === id)
  if (!racer || racer.bot || racer.finishMs !== null) return false
  if (!isCount(msg.chars, room.totalChars) || msg.chars <= racer.chars) return false
  // Held to the whole race's pace from the green light, so sending many small jumps fast earns
  // nothing: one burst allowance in all, not one per message.
  const allowed = Math.floor(((now - room.startAt) / 1000) * MAX_CHARS_PER_SECOND) + BURST_CHARS
  if (allowed <= racer.chars) return false
  racer.chars = Math.min(msg.chars, allowed, room.totalChars)
  // Accuracy is the racer's own count (the server can't see mistakes that were fixed): kept within bounds.
  const cap = room.totalChars * 4
  if (isCount(msg.hits, cap) && isCount(msg.misses, cap)) {
    racer.hits = Math.max(msg.hits, racer.chars)
    racer.misses = msg.misses
  }
  if (racer.chars >= room.totalChars) racer.finishMs = now - room.startAt
  return true
}

/** Moves the bots on to `now` and records their finish. */
function moveBots(room: Room, now: number): void {
  if (room.startAt === null) return
  const ms = now - room.startAt
  for (const racer of room.racers) {
    if (!racer.bot || racer.finishMs !== null || ms <= 0) continue
    racer.chars = Math.min(room.totalChars, Math.floor(botChars(racer.bot, ms)))
    racer.hits = racer.chars
    if (racer.chars >= room.totalChars) racer.finishMs = ms
  }
}

/**
 * Moves the room on to `now`: the green light, the bots, and the end of the race (everyone who is
 * still connected has finished, or the time limit). A friend room whose countdown loses everyone
 * but one goes back to the lobby. `connected` lists the people still here. Returns whether the
 * phase changed.
 */
export function tick(room: Room, now: number, connected: ReadonlySet<string>): boolean {
  if (room.phase === 'countdown' && !enoughRacers(room, connected)) {
    room.racers = room.racers.filter((r) => r.bot || connected.has(r.id))
    if (room.hostId === null || !connected.has(room.hostId)) room.hostId = humans(room)[0]?.id ?? null
    room.phase = 'lobby'
    room.startAt = null
    seatSpectators(room)
    return true
  }
  if (room.phase === 'countdown' && room.startAt !== null && now >= room.startAt) {
    room.phase = 'racing'
    return true
  }
  if (room.phase !== 'racing' || room.startAt === null) return false
  moveBots(room, now)
  const waiting = humans(room).filter((r) => r.finishMs === null && connected.has(r.id))
  if (waiting.length === 0 || now - room.startAt >= raceLimitMs(room.totalChars)) {
    room.phase = 'done'
    return true
  }
  return false
}

/** The next moment `tick` has something to do: the green light, or the time limit. */
export function nextDeadline(room: Room): number | null {
  if (room.startAt === null) return null
  if (room.phase === 'countdown') return room.startAt
  if (room.phase === 'racing') return room.startAt + raceLimitMs(room.totalChars)
  return null
}

/**
 * Whether the next round is agreed: the host pressed Rematch, or every racer still here did. In
 * a public room anyone's press will do.
 */
export function rematchAgreed(room: Room, connected: ReadonlySet<string>): boolean {
  if (room.phase !== 'done' || room.votes.length === 0) return false
  if (room.kind !== 'friend' || (room.hostId !== null && room.votes.includes(room.hostId))) return true
  const racers = here(room, connected)
  return racers.length > 0 && racers.every((r) => room.votes.includes(r.id))
}

/**
 * A racer presses Rematch on the results (spectators can't: they're seated anyway). Returns
 * whether anything changed; then the server checks rematchAgreed() and calls nextRound().
 */
export function voteRematch(room: Room, byId: string): boolean {
  if (room.phase !== 'done' || room.votes.includes(byId)) return false
  if (!humans(room).some((r) => r.id === byId)) return false
  room.votes.push(byId)
  return true
}

/**
 * The next round on a new passage, with everyone still here: racers who left are dropped and
 * spectators take the free lanes. With enough racers the countdown starts at once; without
 * (a friend room down to one) it waits in the lobby for a friend.
 */
export function nextRound(room: Room, now: number, connected: ReadonlySet<string>, textId: string, totalChars: number): void {
  room.racers = room.racers
    .filter((r) => !r.bot && connected.has(r.id))
    .map((r) => ({ ...r, chars: 0, hits: 0, misses: 0, finishMs: null }))
  room.spectators = room.spectators.filter((s) => connected.has(s.id))
  if (room.hostId === null || !connected.has(room.hostId)) room.hostId = room.racers[0]?.id ?? null
  room.phase = 'lobby'
  room.startAt = null
  room.votes = []
  room.textId = textId
  room.totalChars = totalChars
  seatSpectators(room)
  if (enoughRacers(room, connected) && here(room, connected).length > 0) start(room, room.hostId, now, connected)
}

/** Places by finish time; those who didn't finish come after, by how far they got. */
export function places(room: Room): Map<string, number> {
  const order = [...room.racers].sort((a, b) => {
    if (a.finishMs !== null && b.finishMs !== null) return a.finishMs - b.finishMs
    if (a.finishMs !== null) return -1
    if (b.finishMs !== null) return 1
    return b.chars - a.chars
  })
  return new Map(order.map((r, i) => [r.id, i + 1]))
}

export function view(room: Room, now: number): RoomView {
  const over = room.phase === 'done'
  const placed = places(room)
  const racers = room.racers.map((r): RacerView => {
    const shown = over || r.finishMs !== null
    const ms = r.finishMs ?? (room.startAt === null ? 0 : Math.max(0, now - room.startAt))
    return {
      id: r.id,
      name: r.name,
      car: r.car,
      chars: r.chars,
      finishMs: r.finishMs,
      bot: Boolean(r.bot),
      wpm: shown && ms > 0 ? Math.round(r.chars / 5 / (ms / 60_000)) : null,
      accuracy: shown ? (r.hits + r.misses === 0 ? 100 : Math.round((r.hits / (r.hits + r.misses)) * 100)) : null,
      place: shown ? (placed.get(r.id) ?? null) : null,
    }
  })
  const { kind, textId, totalChars, phase, startAt, hostId, round, votes } = room
  return { kind, textId, totalChars, phase, startAt, hostId, round, votes, racers, spectators: room.spectators.length }
}

/** The cars' positions, sent many times a second while racing. */
export function cars(room: Room, now: number): Extract<ServerMessage, { type: 'cars' }> {
  return { type: 'cars', now, round: room.round, cars: room.racers.map((r) => [r.id, r.chars, r.finishMs]) }
}

/**
 * Reads a browser's message without trusting it: anything that isn't one of the four shapes,
 * or is too long to be one, is null.
 */
export function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 200) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const msg = value as Record<string, unknown>
  if (msg.type === 'start' || msg.type === 'rematch') return { type: msg.type }
  // Checked in full by rename(); here only its type and a rough length (code units, so a
  // name of NAME_MAX accented letters in any normal form still fits).
  if (msg.type === 'name') return typeof msg.name === 'string' && msg.name.length <= NAME_MAX * 4 ? { type: 'name', name: msg.name } : null
  if (msg.type === 'progress') {
    const { round, chars, hits, misses } = msg
    if ([round, chars, hits, misses].every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 1e6)) {
      return { type: 'progress', round: round as number, chars: chars as number, hits: hits as number, misses: misses as number }
    }
  }
  return null
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * A message from the room, read in the browser (no Zod there): the shape is checked before use, so
 * a broken or unexpected message is dropped instead of crashing the page.
 */
export function parseServerMessage(raw: unknown): ServerMessage | null {
  if (typeof raw !== 'string' || raw.length > 64_000) return null
  let msg: unknown
  try {
    msg = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObject(msg)) return null
  if (msg.type === 'error') {
    return msg.code === 'full' || msg.code === 'gone' ? { type: 'error', code: msg.code } : null
  }
  if (typeof msg.now !== 'number') return null
  if (msg.type === 'cars') {
    if (typeof msg.round !== 'number' || !Array.isArray(msg.cars)) return null
    const list: [string, number, number | null][] = []
    for (const car of msg.cars) {
      if (!Array.isArray(car) || typeof car[0] !== 'string' || typeof car[1] !== 'number') return null
      list.push([car[0], car[1], typeof car[2] === 'number' ? car[2] : null])
    }
    return { type: 'cars', now: msg.now, round: msg.round, cars: list }
  }
  if (msg.type === 'room') {
    const { room, text, you } = msg
    if (typeof you !== 'string' || !isObject(room) || !isObject(text)) return null
    if (typeof text.id !== 'string' || typeof text.text !== 'string' || typeof text.locale !== 'string') return null
    if (!Array.isArray(room.racers) || typeof room.totalChars !== 'number' || typeof room.round !== 'number') return null
    if (!['lobby', 'countdown', 'racing', 'done'].includes(room.phase as string)) return null
    // The rest comes from our own room code (view() above), typed by the shared ServerMessage.
    return msg as unknown as ServerMessage
  }
  return null
}
