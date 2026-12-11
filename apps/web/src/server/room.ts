import { RoomCreateInputSchema } from '@race/core/race/schema'
import { call } from '@orpc/server'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { clientKey } from './client-key'
import { ValidationError } from './errors'
import { router } from './rpc/router'

/**
 * The website's door to live rooms. It calls the RPC procedure in-process, so the website and the app
 * share one logic (services/room.ts) and one per-visitor limit on opening rooms.
 */

/** Opens a friend room and returns its code. POST: every call makes a new room. */
export const createRoom = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const parsed = RoomCreateInputSchema.safeParse(input)
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid input.')
    return parsed.data
  })
  .handler(async ({ data }) => call(router.room.create, data, { context: { clientKey: await clientKey(getRequest()) } }))
