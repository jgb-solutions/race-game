import * as z from 'zod'
import { LOCALES } from '../locales'

/**
 * The race feature's shapes for the server and the RPC contract (Zod: server side and mobile app
 * only; browser code uses ./texts and ./typing, which have no Zod).
 */

const LocaleSchema = z.enum(LOCALES)

export const RaceTextSourceSchema = z.object({ title: z.string(), author: z.string(), year: z.number().int() })

export const RaceTextSchema = z.object({
  id: z.string(),
  locale: LocaleSchema,
  text: z.string(),
  source: RaceTextSourceSchema.nullable(),
})

/** A passage to race on: in a language, optionally not the one just raced, so "Race again" brings a new one. */
export const RaceTextInputSchema = z.object({
  locale: LocaleSchema,
  avoid: z.string().max(64).optional(),
})

export type RaceTextInput = z.infer<typeof RaceTextInputSchema>

/** A new friend room, in the page's language (its passages are in that language). */
export const RoomCreateInputSchema = z.object({ locale: LocaleSchema })

/** The room's code: the link is /room/<code>, and racers connect to /api/rooms/<code>/live. */
export const RoomCreatedSchema = z.object({ code: z.string().regex(/^[A-HJKMNP-Z2-9]{6}$/) })

export type RoomCreateInput = z.infer<typeof RoomCreateInputSchema>
export type RoomCreated = z.infer<typeof RoomCreatedSchema>
