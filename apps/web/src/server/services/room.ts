import type { Locale } from '@race/core/locales'
import { newRoomCode } from '@race/core/race/room-code'
import type { RoomCreated } from '@race/core/race/schema'
import type { RaceRoom } from '../race-room'

/**
 * Live rooms' server logic, shared by the website's server functions (src/server/room.ts) and the
 * RPC router. The rooms themselves are Durable Objects (src/server/race-room.ts), named by code.
 */

/** Opens a friend room under a fresh code (a new one on the rare clash with a live room). */
export async function createFriendRoom(rooms: DurableObjectNamespace<RaceRoom>, locale: Locale): Promise<RoomCreated> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newRoomCode()
    if (await rooms.getByName(code).open('friend', locale)) return { code }
  }
  throw new Error('No free room code after 5 tries')
}
