import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { LOCALES, localizedPath } from '@race/core/locales'
import { SITE_CSP, securityHeaders } from '../security-headers.ts'

/**
 * Pages built once at deploy time and served as static files by Workers static assets, with no
 * Worker run: the same HTML for every visitor. Everything else (rooms, /api, server functions, 404s,
 * the /en → / redirect) has no file, so it falls through to the Worker.
 */
const PAGES = ['/', '/practice', '/privacy'] as const

export const STATIC_PAGES: string[] = LOCALES.flatMap((locale) => PAGES.map((page) => localizedPath(page, locale)))

/** The file a page is written to with `autoSubfolderIndex: false` (served at the page's path by html_handling). */
function htmlFile(path: string): string {
  return path === '/' ? 'index.html' : `${path.slice(1)}.html`
}

const NONCE_META = /<meta property="csp-nonce" content="([^"]*)"\/>/
const SCRIPT = /<script([^>]*)>([\s\S]*?)<\/script>/g
const EXTERNAL_SCRIPT = /<script(\s[^>]*\bsrc="[^"]*"[^>]*)><\/script>/g
const ATTRIBUTE = /([\w-]+)(?:="([^"]*)")?/g

const unescapeHtml = (value: string) =>
  value
    .replaceAll('&quot;', '"')
    .replaceAll('&#x27;', "'")
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')

/** A JS string literal that is also safe inside an HTML `<script>` (no `</script>` can appear). */
const jsString = (value: string) => JSON.stringify(value).replaceAll('<', '\\u003c')

/**
 * The inline script that adds an external script as an element with the same attributes, so it is
 * not parser-inserted and 'strict-dynamic' trusts it (and every module it imports).
 */
export function scriptLoader(attributes: [name: string, value: string][]): string {
  const set = attributes.map(([name, value]) => `s.setAttribute(${jsString(name)},${jsString(value)});`).join('')
  return `var s=document.createElement('script');${set}document.head.appendChild(s)`
}

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('base64')

/**
 * Makes a prerendered page safe to serve from a file, and returns the hashes of its inline scripts.
 * - The nonce the prerender run put on every tag is removed: a nonce written into a file is the same
 *   for every visitor, so it would protect nothing. The page's scripts are allowed by hash instead.
 * - Each external `<script src>` (the entry module, Cloudflare's analytics beacon) is added by a
 *   small inline script instead (web.dev's strict-CSP recipe for hashes): a hash can't vouch for an
 *   external file in every browser, and a script element added by a trusted script is trusted
 *   through 'strict-dynamic', with every module it imports. An inline `import()` is not enough:
 *   Chromium treats it as coming from the parser-inserted script and blocks it.
 */
export function finishPage(html: string): { html: string; hashes: string[] } {
  const nonce = NONCE_META.exec(html)?.[1]
  let out = html.replace(NONCE_META, '')
  if (nonce) out = out.replaceAll(` nonce="${nonce}"`, '')
  out = out.replace(EXTERNAL_SCRIPT, (_, attributes: string) => {
    const pairs = [...attributes.matchAll(ATTRIBUTE)].map(([, name, value]): [string, string] => [name ?? '', unescapeHtml(value ?? '')])
    return `<script>${scriptLoader(pairs)}</script>`
  })
  if (out.includes(' nonce="')) throw new Error('finish-static: a nonce is left in the page')
  const hashes = new Set<string>()
  for (const [, attributes, body] of out.matchAll(SCRIPT)) {
    if (/\bsrc=/.test(attributes ?? '')) throw new Error(`finish-static: an external script tag is left in the page: <script${attributes}>`)
    // JSON-LD is data, never run, so CSP doesn't apply to it.
    if (/type="application\/ld\+json"/.test(attributes ?? '')) continue
    hashes.add(sha256(body ?? ''))
  }
  return { html: out, hashes: [...hashes] }
}

const DAY = 86_400

/** Cache rules by kind of file. Workers static assets send ETags, so `max-age=0` pages revalidate cheaply. */
export const CACHE_RULES: { paths: string[]; value: string }[] = [
  // Vite's output: the file name changes with the content.
  { paths: ['/assets/*'], value: 'public, max-age=31536000, immutable' },
  // Icons and share images keep their names when they change.
  {
    paths: [
      '/og/*',
      '/jgb-products/*',
      '/favicon.ico',
      '/favicon.svg',
      '/icons.svg',
      '/apple-touch-icon.png',
      '/icon-*',
      '/site.webmanifest',
    ],
    value: `public, max-age=${DAY}, stale-while-revalidate=${7 * DAY}`,
  },
  { paths: ['/sitemap.xml', '/robots.txt', '/ads.txt'], value: 'public, max-age=3600' },
]

/**
 * The `_headers` file for Workers static assets (it applies only to files, never to the Worker's
 * own responses, which set their headers in src/server.ts). Every file gets the security headers;
 * each page gets its own CSP with its scripts' hashes.
 */
export function headersFile(pages: { path: string; hashes: string[] }[]): string {
  const common = securityHeaders(SITE_CSP)
  delete common['Content-Security-Policy']
  const block = (path: string, headers: Record<string, string>) =>
    [path, ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)].join('\n')
  const blocks = [
    '# Written by scripts/finish-static.ts at build time. Do not edit.',
    block('/*', common),
    ...CACHE_RULES.flatMap(({ paths, value }) => paths.map((path) => block(path, { 'Cache-Control': value }))),
    // An SVG opened on its own is a document that could run script: ours never need to.
    block('/*.svg', { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" }),
    ...pages.map(({ path, hashes }) =>
      block(path, {
        'Content-Security-Policy': securityHeaders(SITE_CSP, { hashes })['Content-Security-Policy'] ?? '',
        // Always asked again (with the ETag), so a deploy shows at once.
        'Cache-Control': 'public, max-age=0, must-revalidate',
      }),
    ),
  ]
  const text = `${blocks.join('\n\n')}\n`
  const rules = blocks.length - 1
  if (rules > 100) throw new Error(`finish-static: ${rules} header rules, over Cloudflare's 100`)
  const long = text.split('\n').find((line) => line.length > 2000)
  if (long) throw new Error(`finish-static: a _headers line is over Cloudflare's 2,000 characters: ${long.slice(0, 80)}…`)
  return text
}

/** Runs after TanStack Start's prerender (its hook is also `order: 'post'`, and this plugin comes later). */
export function finishStatic(): Plugin {
  return {
    name: 'race:finish-static',
    apply: 'build',
    enforce: 'post',
    buildApp: {
      order: 'post',
      async handler(builder) {
        const client = builder.environments.client?.config.build.outDir
        if (!client) throw new Error('finish-static: no client build')
        const pages = []
        for (const path of STATIC_PAGES) {
          const file = join(client, htmlFile(path))
          const { html, hashes } = finishPage(await readFile(file, 'utf8'))
          await writeFile(file, html)
          pages.push({ path, hashes })
        }
        await writeFile(join(client, '_headers'), headersFile(pages))
      },
    },
  }
}
