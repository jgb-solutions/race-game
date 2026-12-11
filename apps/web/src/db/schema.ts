import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * Race has no tables of its own yet: practice keeps the best run on the player's device, and the
 * passages are a list in packages/core. Accounts, stats and leaderboards (v2) add theirs here.
 *
 * Running totals, one row per name, so a page shows a count without COUNT(*), which reads every row
 * (the `sqlite-d1` skill). The health check reads it to prove the database answers.
 */
export const counters = sqliteTable('counters', {
  name: text('name').primaryKey(),
  value: integer('value').notNull().default(0),
})
