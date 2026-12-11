import { oc } from '@orpc/contract'
import * as z from 'zod'
import { LOCALES } from '../locales'
import { RaceTextInputSchema, RaceTextSchema, RoomCreatedSchema, RoomCreateInputSchema } from '../race/schema'

/**
 * The RPC contract (oRPC v2, contract-first): every procedure the mobile app (or any other client)
 * can call, with its input and output schemas. The server implements it in
 * apps/web/src/server/rpc/router.ts; clients get full types from it through ./client.ts, without
 * importing any server code.
 *
 * Always declare .output (otherwise clients see `unknown`). Released app versions keep calling
 * these procedures: extend inputs and outputs, never change or remove them; add new procedures for
 * new needs.
 */
export const contract = {
  race: {
    /** A passage to race on, at random in the language, never `avoid` (the one just raced). */
    text: oc.input(RaceTextInputSchema).output(RaceTextSchema),
    /** Every passage in the language, with its source. */
    texts: oc.input(z.object({ locale: z.enum(LOCALES) })).output(z.array(RaceTextSchema)),
  },
  room: {
    /** Opens a friend room and returns its code; racers then connect over a WebSocket (see RoomCreatedSchema). */
    create: oc.input(RoomCreateInputSchema).output(RoomCreatedSchema),
  },
}
