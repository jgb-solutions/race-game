import { CloudflareRateLimiter } from '@orpc/cloudflare'
import { ratelimit } from '@orpc/ratelimit'
import { implement, ORPCError } from '@orpc/server'
import type { ResponseHeadersHandlerPluginContext } from '@orpc/server/plugins'
import { rpcCacheHeaders } from '@race/core/rpc/cache'
import { contract } from '@race/core/rpc/contract'
import { ValidationError } from '../errors'
import { env } from 'cloudflare:workers'
import * as race from '../services/race'
import * as room from '../services/room'

/**
 * The RPC router: implements the shared contract (packages/core/src/rpc/contract.ts) for the
 * mobile app and other typed clients. Handlers only call services, like the server functions do.
 * Inputs are already validated against the contract's schemas when a handler runs.
 */
const os = implement(contract).$context<RpcContext>()

/**
 * What every call carries: response headers (set by the Response Headers plugin in
 * src/routes/api/rpc.$.ts), and the caller's hashed key for rate limits (src/server/client-key.ts),
 * which the RPC route and the server functions both pass.
 */
export type RpcContext = ResponseHeadersHandlerPluginContext & { clientKey: string }

/** Turns our ValidationError into a typed BAD_REQUEST the client can read. */
const validationErrors = os.middleware(async ({ next }) => {
  try {
    return await next()
  } catch (error) {
    if (error instanceof ValidationError) throw new ORPCError('BAD_REQUEST', { message: error.message })
    throw error
  }
})

/**
 * CDN cache headers for the cacheable reads (packages/core/src/rpc/cache.ts), through the Response
 * Headers plugin. Only a successful answer gets them, and a handler that chose its own keeps it
 * (`context.resHeaders?.set('cache-control', 'no-store')` for an answer that mustn't be shared).
 * In-process calls (server functions) have no resHeaders and are left alone.
 */
const cdnCache = os.middleware(async ({ context, next, path }) => {
  const result = await next()
  const headers = rpcCacheHeaders(path)
  if (headers && context.resHeaders && !context.resHeaders.has('cache-control')) {
    for (const [name, value] of Object.entries(headers)) context.resHeaders.set(name, value)
  }
  return result
})

const base = os.use(validationErrors).use(cdnCache)

/** Rooms a visitor may open: the binding's limit (wrangler.jsonc), shared by the website and the app. */
const roomCreateLimit = ratelimit({
  limiter: () => new CloudflareRateLimiter(env.ROOM_CREATE_LIMIT, { prefix: 'room-create:' }),
  key: ({ context }) => context.clientKey,
})

export const router = base.router({
  race: {
    text: base.race.text.handler(({ input }) => race.raceText(input)),
    texts: base.race.texts.handler(({ input }) => race.raceTexts(input.locale)),
  },
  room: {
    create: base.room.create.use(roomCreateLimit).handler(({ input }) => room.createFriendRoom(env.RACE_ROOM, input.locale)),
  },
})
