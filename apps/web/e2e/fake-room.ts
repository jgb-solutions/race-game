import type { Page } from '@playwright/test'
import type { RaceText } from '@race/core/race/texts'
import {
  COUNTDOWN_MS,
  join,
  newRoom,
  parseClientMessage,
  progress,
  rename,
  type Room,
  type ServerMessage,
  start,
  tick,
  view,
} from '@race/core/race/room'
import { textChars } from '@race/core/race/typing'

/**
 * A friend room without the server: the page's WebSocket is answered in the test by the same room
 * rules the Durable Object runs (packages/core/src/race/room.ts), on a short fixed passage, with no
 * countdown, no pace limit wait and no rate limits. For tests that need the room's screens (contrast),
 * not the server: room.spec.ts covers the real one.
 */
export type FakeRoom = {
  /** A second racer joins the lobby. */
  addFriend(): void
  /** The friend reaches the finish line (the race ends when you do too). */
  friendFinishes(): void
}

const HEAD_START_MS = 5000

export const FAKE_PASSAGE = 'Fast cars race past the old harbour at night.'

export async function fakeRoom(page: Page): Promise<FakeRoom> {
  const text: RaceText = { id: 'e2e-short', locale: 'en', text: FAKE_PASSAGE, source: null }
  const room: Room = newRoom('friend', text.id, textChars(text.text))
  const connected = new Set<string>()
  let send: ((msg: ServerMessage) => void) | null = null

  const sendRoom = () => {
    const now = Date.now()
    send?.({ type: 'room', now, you: 'you', room: view(room, now), text })
  }
  /** As the Durable Object's moveOn: run the rules to now and tell the page when the phase changes. */
  const moveOn = () => {
    if (tick(room, Date.now(), connected)) sendRoom()
  }

  await page.routeWebSocket(/\/api\/rooms\/[^/]+\/live$/, (ws) => {
    send = (msg) => ws.send(JSON.stringify(msg))
    join(room, 'you', 'Red Fox', Date.now())
    connected.add('you')
    sendRoom()
    ws.onMessage((raw) => {
      const msg = parseClientMessage(typeof raw === 'string' ? raw : raw.toString())
      if (!msg) return
      const now = Date.now()
      if (msg.type === 'start') {
        // Started as if the countdown and a few seconds of racing had already run: the race is live
        // at once, and the pace limit (25 characters a second from the green light) covers the passage.
        if (start(room, 'you', now, connected)) {
          room.startAt = now - COUNTDOWN_MS - HEAD_START_MS
          moveOn()
        }
        sendRoom()
      } else if (msg.type === 'progress') {
        if (progress(room, 'you', msg, now)) moveOn()
      } else if (msg.type === 'name') {
        if (rename(room, 'you', msg.name)) sendRoom()
      }
    })
  })

  return {
    addFriend() {
      join(room, 'friend', 'Blue Owl', Date.now())
      connected.add('friend')
      sendRoom()
    },
    friendFinishes() {
      const chars = room.totalChars
      progress(room, 'friend', { type: 'progress', round: room.round, chars, hits: chars, misses: 0 }, Date.now())
      moveOn()
    },
  }
}
