import { describe, expect, it } from 'bun:test'
import { createHash } from 'node:crypto'
import { CACHE_RULES, scriptLoader, finishPage, headersFile, STATIC_PAGES } from './finish-static'

const sha = (text: string) => createHash('sha256').update(text).digest('base64')

const PAGE = [
  '<html><head><meta property="csp-nonce" content="abc123=="/>',
  '<link rel="modulepreload" href="/assets/main-1.js" nonce="abc123=="/>',
  '<script type="application/ld+json" nonce="abc123==">{"@type":"WebSite"}</script>',
  '<script nonce="abc123==">document.documentElement.dataset.theme="x"</script>',
  '<script defer="" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="{&quot;token&quot;:&quot;t&lt;/script&gt;&quot;}" nonce="abc123=="></script>',
  '</head><body><script type="module" async="" src="/assets/index-AbC_1.js" nonce="abc123=="></script></body></html>',
].join('')

describe('finishPage', () => {
  const { html, hashes } = finishPage(PAGE)
  const entry = scriptLoader([
    ['type', 'module'],
    ['async', ''],
    ['src', '/assets/index-AbC_1.js'],
  ])
  const beacon = scriptLoader([
    ['defer', ''],
    ['src', 'https://static.cloudflareinsights.com/beacon.min.js'],
    ['data-cf-beacon', '{"token":"t</script>"}'],
  ])

  it('removes the baked-in nonce and its meta', () => {
    expect(html).not.toContain('nonce')
    expect(html).not.toContain('abc123')
  })

  it('adds each external script from an inline loader, with all its attributes', () => {
    expect(html).toContain(`<script>${entry}</script>`)
    expect(html).toContain(`<script>${beacon}</script>`)
    expect(html).not.toMatch(/<script[^>]*\bsrc=/)
  })

  it('never lets an attribute value close the inline script', () => {
    expect(beacon).not.toContain('</script>')
    expect(html.match(/<\/script>/g)?.length).toBe(4)
  })

  it('hashes every inline script except JSON-LD', () => {
    expect(hashes.sort()).toEqual([sha('document.documentElement.dataset.theme="x"'), sha(entry), sha(beacon)].sort())
  })
})

describe('headersFile', () => {
  const text = headersFile(STATIC_PAGES.map((path) => ({ path, hashes: [sha(path)] })))
  const rule = (path: string) => text.split('\n\n').find((block) => block.startsWith(`${path}\n`)) ?? ''

  it('gives every file the security headers but no CSP of its own', () => {
    expect(rule('/*')).toContain('X-Frame-Options: DENY')
    expect(rule('/*')).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains')
    expect(rule('/*')).not.toContain('Content-Security-Policy')
  })

  it('sandboxes SVG files opened on their own', () => {
    expect(rule('/*.svg')).toContain("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox")
  })

  it('gives each page its own hash CSP, revalidated on every visit', () => {
    for (const path of STATIC_PAGES) {
      expect(rule(path)).toContain(`'sha256-${sha(path)}'`)
      expect(rule(path)).toContain('Cache-Control: public, max-age=0, must-revalidate')
      expect(rule(path)).not.toContain('nonce-')
    }
  })

  it('caches hashed assets for a year, icons for a day, the sitemap for an hour', () => {
    expect(rule('/assets/*')).toContain('max-age=31536000, immutable')
    expect(rule('/og/*')).toContain('max-age=86400, stale-while-revalidate')
    expect(rule('/sitemap.xml')).toContain('max-age=3600')
    expect(rule('/robots.txt')).toContain('max-age=3600')
    expect(CACHE_RULES.flatMap((r) => r.paths)).not.toContain('/room/*')
  })

  it('builds every page in every language', () => {
    expect(STATIC_PAGES).toEqual(['/', '/practice', '/privacy', '/fr', '/fr/practice', '/fr/privacy', '/es', '/es/practice', '/es/privacy'])
  })
})
