import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'
import type { Locale } from '../../../packages/core/src/locales.ts'

/**
 * The practice page's passages, one static file per language, written at build time
 * (`/assets/texts/en.<hash>.json`): the browser downloads its language's list to pick a passage and
 * "next text", and a cache miss is a static asset, never a Worker run. The content hash in the name
 * lets `/assets/*` keep its one-year immutable cache rule (scripts/finish-static.ts). The page's
 * code reads the names from `__RACE_TEXT_FILES__` (src/lib/race-texts.ts); dev serves the same paths.
 */
export async function raceTextFiles(): Promise<{ files: Record<Locale, string>; bodies: Map<string, string> }> {
  // Loaded here rather than at the top: Vite's config loader would otherwise bundle core's
  // extensionless imports, which its coming native loader can't read (a computed path is left alone).
  const core = (path: string) => new URL(`../../../packages/core/src/${path}`, import.meta.url).href
  const { LOCALES }: typeof import('../../../packages/core/src/locales.ts') = await import(/* @vite-ignore */ core('locales.ts'))
  const { textsFor }: typeof import('../../../packages/core/src/race/texts.ts') = await import(/* @vite-ignore */ core('race/texts.ts'))
  const bodies = new Map<string, string>()
  const files = {} as Record<Locale, string>
  for (const locale of LOCALES) {
    const body = JSON.stringify(textsFor(locale))
    const hash = createHash('sha256').update(body).digest('hex').slice(0, 10)
    const path = `/assets/texts/${locale}.${hash}.json`
    files[locale] = path
    bodies.set(path, body)
  }
  return { files, bodies }
}

export function raceTexts(): Plugin {
  let bodies = new Map<string, string>()
  return {
    name: 'race-texts',
    async config() {
      const built = await raceTextFiles()
      bodies = built.bodies
      return { define: { __RACE_TEXT_FILES__: JSON.stringify(built.files) } }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const body = req.url ? bodies.get(req.url.split('?')[0] ?? '') : undefined
        if (!body) return next()
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.end(body)
      })
    },
    generateBundle() {
      if (this.environment.name !== 'client') return
      for (const [path, source] of bodies) this.emitFile({ type: 'asset', fileName: path.slice(1), source })
    },
  }
}
