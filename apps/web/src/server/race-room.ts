import { DurableObject } from 'cloudflare:workers'
import type { Locale } from '@race/core/locales'
import {
  cars,
  type ClientMessage,
  join,
  leave,
  newRoom,
  nextDeadline,
  parseClientMessage,
  nextRound,
  progress,
  rematchAgreed,
  rename,
  type Room,
  type RoomKind,
  type ServerMessage,
  start,
  startingName,
  tick,
  upgradeRoom,
  view,
  voteRematch,
} from '@race/core/race/room'
import { pickText, textById } from '@race/core/race/texts'
import { textChars } from '@race/core/race/typing'

/** What each racer's socket keeps across hibernation (well under the 16 KB limit). */
/** Messages a racer's socket may send in one second before the room closes it. */
const MAX_MESSAGES_PER_SECOND = 30

/** The racer's name lives in the stored room (rename() changes it there), so the socket keeps only the id. */
type Attachment = { id: string }

/** How often the cars' positions go out while racing: smooth enough, and one message for everyone. */
const CARS_MS = 100

/** A finished room with no one left is forgotten after this. */
const FORGET_MS = 60 * 60_000

/**
 * One live race room (packages/core/src/race/room.ts has the rules). Racers connect over
 * WebSockets that hibernate between messages (ctx.acceptWebSocket), so a waiting lobby costs
 * nothing. The room itself is kept in the object's own storage, so it survives a hibernation; each
 * racer's id rides on their socket. While racing, a timer sends the cars every CARS_MS,
 * which keeps the object awake for the race; an alarm moves the room on at the green light and the
 * time limit, and forgets it an hour after everyone has gone.
 *
 * Nothing here is written to D1: names and progress live only as long as the room.
 */
export class RaceRoom extends DurableObject<Env> {
  private room: Room | null
  private timer: ReturnType<typeof setInterval> | null = null
  private locale: Locale | null

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Runs again after every hibernation: read the room back, nothing else.
    const stored = ctx.storage.kv.get<Room>('room')
    this.room = stored ? upgradeRoom(stored) : null
    this.locale = ctx.storage.kv.get<Locale>('locale') ?? null
  }

  /** Opens the room: called once by the Worker when a friend room is made. */
  async open(kind: RoomKind, locale: Locale): Promise<boolean> {
    if (this.room) return false
    const text = pickText(locale, Math.random())
    this.locale = locale
    this.room = newRoom(kind, text.id, textChars(text.text))
    this.save()
    await this.ctx.storage.setAlarm(Date.now() + FORGET_MS)
    return true
  }

  /** A racer connects. The Worker has checked the request (src/server/room-socket.ts). */
  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    const room = this.room
    const now = Date.now()
    if (!room) return this.refuse(server, client, 'gone')
    const id = crypto.randomUUID()
    // A fun generated name (ROOM_RULES.names); the page then sends the one saved on the device, if any.
    // Arriving mid-race (or to a full room) makes a spectator, who races in the next round.
    const joined = join(room, id, startingName(room, this.locale ?? 'en'), now)
    if (!joined.ok) return this.refuse(server, client, joined.code)
    server.serializeAttachment({ id } satisfies Attachment)
    this.save()
    this.sendRoom(now)
    return new Response(null, { status: 101, webSocket: client })
  }

  /** Messages per socket in the current second (in memory: a wake from hibernation starts afresh). */
  private readonly rate = new WeakMap<WebSocket, { second: number; count: number }>()

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (this.flooding(ws)) {
      ws.close(1008, 'Too many messages')
      return
    }
    const me = this.who(ws)
    const msg = parseClientMessage(raw)
    if (!me || !msg || !this.room) return
    await this.handle(me.id, msg)
  }

  /** A browser sends about 8 messages a second while racing; far more is a script, so it's let go. */
  private flooding(ws: WebSocket): boolean {
    const second = Math.floor(Date.now() / 1000)
    const seen = this.rate.get(ws)
    if (!seen || seen.second !== second) {
      this.rate.set(ws, { second, count: 1 })
      return false
    }
    return ++seen.count > MAX_MESSAGES_PER_SECOND
  }

  override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    const me = this.who(ws)
    // The runtime answers the close itself on our compatibility date; closing again is harmless.
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason)
    } catch {
      // Already closed.
    }
    if (!me || !this.room) return
    const now = Date.now()
    leave(this.room, me.id)
    this.moveOn(now)
    // The one racer who hadn't pressed Rematch left: the others' votes now carry it.
    if (rematchAgreed(this.room, this.connected())) this.newRound(now)
    this.save()
    this.sendRoom(now)
    await this.schedule(now)
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011, 'error')
  }

  /** The green light, the time limit, or an empty room to forget. */
  override async alarm(): Promise<void> {
    const now = Date.now()
    if (this.room && this.connected().size === 0 && (this.room.phase === 'lobby' || this.room.phase === 'done')) {
      await this.ctx.storage.deleteAll()
      this.room = null
      return
    }
    this.moveOn(now)
    this.save()
    await this.schedule(now)
  }

  private async handle(id: string, msg: ClientMessage): Promise<void> {
    const room = this.room
    if (!room) return
    const now = Date.now()
    if (msg.type === 'start') {
      if (!start(room, id, now, this.connected())) return
      this.save()
      this.sendRoom(now)
      await this.schedule(now)
    } else if (msg.type === 'progress') {
      if (progress(room, id, msg, now)) this.moveOn(now)
    } else if (msg.type === 'name') {
      // rename() checks it all again (lobby only, length, characters, word filter, unique in the room).
      if (!rename(room, id, msg.name)) return
      this.save()
      this.sendRoom(now)
    } else if (msg.type === 'rematch') {
      if (!voteRematch(room, id)) return
      if (rematchAgreed(room, this.connected())) this.newRound(now)
      this.save()
      this.sendRoom(now)
      await this.schedule(now)
    }
  }

  /** The next round on a new passage: spectators seated, and the countdown at once with two racers. */
  private newRound(now: number): void {
    const room = this.room
    if (!room) return
    const text = pickText(this.locale ?? 'en', Math.random(), room.textId)
    nextRound(room, now, this.connected(), text.id, textChars(text.text))
  }

  /** Runs the rules up to now; on a change of phase, tells everyone and starts or stops the car timer. */
  private moveOn(now: number): void {
    const room = this.room
    if (!room) return
    if (tick(room, now, this.connected())) {
      this.save()
      this.sendRoom(now)
    }
    if (room.phase === 'racing' && !this.timer) {
      this.timer = setInterval(() => this.sendCars(), CARS_MS)
    } else if (room.phase !== 'racing' && this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private sendCars(): void {
    const room = this.room
    if (!room) return
    const now = Date.now()
    this.moveOn(now)
    if (room.phase === 'racing') this.broadcast(cars(room, now))
  }

  /** The next alarm: the room's next deadline, or the time to forget it. */
  private async schedule(now: number): Promise<void> {
    const due = this.room ? nextDeadline(this.room) : null
    await this.ctx.storage.setAlarm(due ?? now + FORGET_MS)
  }

  private sendRoom(now: number): void {
    const room = this.room
    if (!room) return
    const shown = view(room, now)
    const text = textById(room.textId)
    if (!text) return
    for (const ws of this.ctx.getWebSockets()) {
      const me = this.who(ws)
      if (me) this.send(ws, { type: 'room', now, you: me.id, room: shown, text })
    }
  }

  private broadcast(msg: ServerMessage): void {
    const data = JSON.stringify(msg)
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(data)
      } catch {
        // A socket that is closing: its close handler tidies up.
      }
    }
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    try {
      ws.send(JSON.stringify(msg))
    } catch {
      // Closing.
    }
  }

  private refuse(server: WebSocket, client: WebSocket, code: Extract<ServerMessage, { type: 'error' }>['code']): Response {
    this.send(server, { type: 'error', code })
    server.close(4000, code)
    return new Response(null, { status: 101, webSocket: client })
  }

  private who(ws: WebSocket): Attachment | null {
    const value: unknown = ws.deserializeAttachment()
    if (typeof value !== 'object' || value === null) return null
    const { id } = value as Partial<Attachment>
    return typeof id === 'string' ? { id } : null
  }

  /** The racers whose sockets are still open. */
  private connected(): Set<string> {
    const ids = new Set<string>()
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue
      const me = this.who(ws)
      if (me) ids.add(me.id)
    }
    return ids
  }

  private save(): void {
    if (!this.room) return
    this.ctx.storage.kv.put('room', this.room)
    if (this.locale) this.ctx.storage.kv.put('locale', this.locale)
  }
}
