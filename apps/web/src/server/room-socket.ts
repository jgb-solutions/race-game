import { env } from 'cloudflare:workers'
import { parseRoomCode } from '@race/core/race/room-code'
import { clientKey } from './client-key'

/** Racers connect to a room at /api/rooms/<code>/live. */
const PATH = /^\/api\/rooms\/([^/]+)\/live$/

/**
 * Hands a racer's WebSocket to their room's Durable Object, or returns null when the request isn't
 * for a room. Checks before the room sees it: a GET upgrade, a well-formed code, and a page on this
 * site (a browser always sends Origin on a WebSocket; another site's page can't join our rooms).
 * The mobile app sends no Origin, so a missing one is allowed: rooms hold no account or cookie.
 * Each visitor may open only so many sockets (ROOM_JOIN_LIMIT, keyed like the room-creation limit),
 * so guessing codes or waking rooms in a loop stops before any room is reached.
 */
export function roomSocket(request: Request): Promise<Response> | Response | null {
  const url = new URL(request.url)
  const match = PATH.exec(url.pathname)
  if (!match) return null
  const code = parseRoomCode(match[1])
  if (!code || code !== match[1]) return new Response('Not found', { status: 404 })
  if (request.method !== 'GET' || request.headers.get('Upgrade') !== 'websocket') {
    return new Response('Expected a WebSocket', { status: 426 })
  }
  const origin = request.headers.get('Origin')
  if (origin !== null && origin !== url.origin) return new Response('Forbidden', { status: 403 })
  return join(request, code)
}

async function join(request: Request, code: string): Promise<Response> {
  const { success } = await env.ROOM_JOIN_LIMIT.limit({ key: `room-join:${await clientKey(request)}` })
  if (!success) return new Response('Too many requests', { status: 429 })
  return env.RACE_ROOM.getByName(code).fetch(request)
}
