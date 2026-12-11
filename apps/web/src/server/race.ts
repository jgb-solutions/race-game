import { RaceTextInputSchema } from '@race/core/race/schema'
import { createServerFn } from '@tanstack/react-start'
import { ValidationError } from './errors'
import * as race from './services/race'

/**
 * The website's door to the race feature: server functions the pages call (typed end to end by
 * TanStack Start). No logic here: it lives in services/race.ts, shared with the RPC router.
 */

/** A passage to race on. POST: each call picks a new one, so it is never cached. */
export const getRaceText = createServerFn({ method: 'POST' })
  .validator((input: unknown) => {
    const parsed = RaceTextInputSchema.safeParse(input)
    if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid input.')
    return parsed.data
  })
  .handler(({ data }) => race.raceText(data))
