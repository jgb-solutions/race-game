/// <reference types="bun-types/sqlite" />
// bun:sqlite's types for this test only: the Worker code around it can't use Bun's runtime.
import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { getTableColumns } from 'drizzle-orm'
import * as schema from './schema'

/**
 * Query plans for the SQL this app sends to D1 (the `sqlite-d1` skill). D1 runs SQLite, so a
 * bun:sqlite database built from the same migrations plans each query the way D1 does, with no
 * Worker or network. Add a check here for every request-path query on a table that can grow: a
 * filtered query must show SEARCH, never `SCAN <table>`, and nothing may sort a whole table.
 */

/** A fresh SQLite database with every migration in drizzle/, as D1 has them. */
function migrated() {
  const sqlite = new Database(':memory:')
  const folder = fileURLToPath(new URL('../../drizzle/', import.meta.url))
  for (const file of readdirSync(folder)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    for (const statement of readFileSync(folder + file, 'utf8').split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.run(statement)
    }
  }
  return sqlite
}

test('the migrations build the tables the schema declares, and drop the example ones', () => {
  const sqlite = migrated()
  const tables = sqlite
    .query<{ name: string }, []>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\'",
    )
    .all()
    .map((row) => row.name)
  expect(tables).toEqual(['counters'])
  sqlite.close()
})

// A column with $defaultFn or $onUpdateFn is filled when .prepare() builds the statement, not when it
// runs, so a prepared write would store the first call's value forever (JGB Tools, 2026-12-03). Defaults
// of written tables are SQL (created_at's `(unixepoch())`), which SQLite fills per row; a JS one must
// be passed to the prepared statement as a sql.placeholder value instead.
test('no column a prepared statement writes has a JS-side default', () => {
  for (const [name, column] of Object.entries(getTableColumns(schema.counters))) {
    expect({ name, defaultFn: column.defaultFn, onUpdateFn: column.onUpdateFn }).toEqual({
      name,
      defaultFn: undefined,
      onUpdateFn: undefined,
    })
  }
})
