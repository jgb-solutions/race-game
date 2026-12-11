#!/usr/bin/env bun
/**
 * Lets Cloudflare's local runtime (Miniflare, used by `vite dev`, `vite preview` and wrangler) run
 * on Bun's runtime. Runs after every `bun install` (root postinstall).
 *
 * Why: under Bun, the bare `undici` specifier resolves to Bun's built-in shim even when the package
 * is installed, and that shim ignores fetch's `dispatcher` (its Pool/Agent have no `dispatch()`).
 * Miniflare reaches workerd through an undici dispatcher, so under `bun --bun` its requests go to
 * http://localhost:80 and `vite dev` dies with ECONNREFUSED (`__vite_plugin_cloudflare_get_export_types__`).
 * Rewriting Miniflare's `require("undici")` to `require("undici/index.js")` loads the real package.
 *
 * Upstream: oven-sh/bun#17799 (remove the shim), fix PRs oven-sh/bun#36102 (resolve bare `undici`
 * to the installed package) and oven-sh/bun#39250 (a working shim dispatcher). Check again on
 * 2026-12-15 and on each Bun release: once Bun resolves `undici` to the installed package, this
 * script does nothing, and it can be deleted with its postinstall entry and CI step.
 *
 *   bun scripts/fix-miniflare-undici.ts           # patch if needed (idempotent)
 *   bun scripts/fix-miniflare-undici.ts --check   # CI: fail if a patch is needed and missing
 */
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const BARE = 'require("undici")'
const REAL = 'require("undici/index.js")'
const check = Bun.argv.includes('--check')
const require = createRequire(join(process.cwd(), 'package.json'))

/** True while Bun still maps bare `undici` to its built-in shim (it resolves to the name, not a path). */
function bunShadowsUndici(): boolean {
  if (typeof Bun === 'undefined') return false
  try {
    return !require.resolve('undici').includes('/')
  } catch {
    return true
  }
}

/** Every Miniflare copy the Cloudflare tools load (usually one, hoisted). */
function miniflareCopies(): string[] {
  const found = new Set<string>()
  for (const tool of ['@cloudflare/vite-plugin', 'wrangler']) {
    try {
      const fromTool = createRequire(require.resolve(`${tool}/package.json`))
      found.add(dirname(fromTool.resolve('miniflare/package.json')))
    } catch {
      // The tool isn't installed in this project.
    }
  }
  return [...found]
}

if (!bunShadowsUndici()) process.exit(0)

let failed = false
for (const dir of miniflareCopies()) {
  const file = join(dir, 'dist/src/index.js')
  const version = (await Bun.file(join(dir, 'package.json')).json()).version as string
  const text = await Bun.file(file).text()
  const bare = text.split(BARE).length - 1
  if (bare === 0) {
    if (!text.includes(REAL)) {
      // Miniflare changed how it loads undici: this fix no longer applies and needs a fresh look.
      console.error(`miniflare ${version}: no require("undici") to patch in ${file}; re-check scripts/fix-miniflare-undici.ts.`)
      failed = true
    }
    continue
  }
  if (check) {
    console.error(`miniflare ${version}: not patched for Bun (${bare} bare require("undici") left). Run bun install.`)
    failed = true
    continue
  }
  await Bun.write(file, text.replaceAll(BARE, REAL))
  console.log(`Patched miniflare ${version} to load the real undici under Bun (oven-sh/bun#17799).`)
}
process.exit(failed ? 1 : 0)
