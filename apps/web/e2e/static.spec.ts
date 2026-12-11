import { longestOf } from '@race/core/race/pick'
import { textsFor } from '@race/core/race/texts'
import { STATIC_PAGES } from '../scripts/finish-static'
import { expect, open, test } from './fixtures'

/**
 * The prerendered pages are files served by Workers static assets, with their headers from the
 * `_headers` file that scripts/finish-static.ts writes. One test per kind of route.
 */

test('prerendered pages: hash CSP, no nonce, revalidated on every visit', async ({ request }) => {
  for (const path of STATIC_PAGES) {
    const res = await request.get(path)
    expect(res.status(), path).toBe(200)
    const headers = res.headers()
    const csp = headers['content-security-policy'] ?? ''
    expect(csp, path).toContain("'sha256-")
    expect(csp, path).toContain("'strict-dynamic'")
    expect(csp, path).not.toContain('nonce-')
    expect(csp, path).not.toContain("'unsafe-eval'")
    expect(headers['cache-control'], path).toBe('public, max-age=0, must-revalidate')
    expect(headers['x-frame-options'], path).toBe('DENY')
    const html = await res.text()
    expect(html, path).not.toContain('nonce=')
    expect(html, path).not.toMatch(/<script\b[^>]*\bsrc=/)
  }
})

test('prerendered pages hydrate with no CSP violation @webkit @mobile', async ({ page }) => {
  // The fixture fails the test on any violation; hydration proves the entry import and its preloads ran.
  for (const path of ['/fr/practice', '/es/privacy', '/']) await open(page, path)
  // A client-side move from a static page: the practice page's loader reads its static passage file.
  await page.getByRole('link', { name: 'Practice' }).first().click()
  await expect(page).toHaveURL(/\/practice$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('Worker pages keep a fresh nonce and no shared cache', async ({ request }) => {
  const res = await request.get('/room/ZZZZZ')
  const headers = res.headers()
  expect(headers['content-security-policy']).toMatch(/'nonce-[^']+'/)
  expect(headers['content-security-policy']).not.toContain("'sha256-")
  expect(headers['cache-control'] ?? '').not.toContain('max-age=31536000')
})

// HTTPS only, from the static files (_headers /*) and the Worker's own responses alike (no preload).
test('static files and Worker responses send HSTS', async ({ request }) => {
  const hsts = 'max-age=31536000; includeSubDomains'
  for (const path of ['/', '/fr/practice', '/robots.txt', '/favicon.svg', '/room/ZZZZZ', '/api/health', '/no-such-page']) {
    expect((await request.get(path)).headers()['strict-transport-security'], path).toBe(hsts)
  }
  const html = await (await request.get('/')).text()
  const asset = /setAttribute\("src","(\/assets\/[^"]+\.js)"\)/.exec(html)?.[1] ?? ''
  expect((await request.get(asset)).headers()['strict-transport-security'], asset).toBe(hsts)
})

test('built assets are immutable for a year', async ({ request }) => {
  const html = await (await request.get('/')).text()
  const asset = /setAttribute\("src","(\/assets\/[^"]+\.js)"\)/.exec(html)?.[1]
  expect(asset, 'the entry import').toBeTruthy()
  const res = await request.get(asset ?? '')
  expect(res.status()).toBe(200)
  expect(res.headers()['cache-control']).toBe('public, max-age=31536000, immutable')
})

test('icons a day, sitemap and robots an hour', async ({ request }) => {
  for (const path of ['/favicon.svg', '/og/home.png']) {
    expect((await request.get(path)).headers()['cache-control'], path).toBe('public, max-age=86400, stale-while-revalidate=604800')
  }
  expect((await request.get('/favicon.svg')).headers()['content-security-policy']).toContain('sandbox')
  for (const path of ['/sitemap.xml', '/robots.txt']) {
    expect((await request.get(path)).headers()['cache-control'], path).toBe('public, max-age=3600')
  }
})

test('the practice page picks its passage in the browser, from a static file, with no layout shift @webkit @mobile', async ({
  page,
  request,
}) => {
  // Crawlers and visitors without JavaScript get a real passage in the prerendered HTML: the longest,
  // so the random one the browser swaps in always fits the box.
  const html = await (await request.get('/practice')).text()
  expect(html).toContain(longestOf(textsFor('en')).text.split(' ').slice(0, 6).join(' '))

  // Layout shifts, where the browser reports them (Chromium), from the first paint.
  await page.addInitScript(() => {
    const w = window as unknown as { __shift: number }
    w.__shift = 0
    if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
          if (!entry.hadRecentInput) w.__shift += entry.value
      }).observe({ type: 'layout-shift', buffered: true })
    }
  })
  const worker: string[] = []
  page.on('request', (req) => {
    if (/\/_serverFn\/|\/api\//.test(req.url())) worker.push(req.url())
  })
  // Every browser: the typing box doesn't move when the passage is swapped. The passage file is held
  // until the page (fonts included) has settled and the box is measured, then let through.
  let release = () => {}
  await page.route('**/assets/texts/**', async (route) => {
    await new Promise<void>((done) => (release = done))
    await route.continue()
  })
  const inputTop = () => page.evaluate(() => document.getElementById('race-input')?.getBoundingClientRect().top ?? NaN)

  const seen = new Set<string>()
  for (let load = 0; load < 12 && seen.size < 2; load++) {
    await open(page, '/practice')
    const input = page.getByLabel('Type the passage here')
    await expect(input).toBeDisabled()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const before = await inputTop()
    release()
    await expect(input).toBeEnabled()
    seen.add((await page.locator('.passage').textContent()) ?? '')
    // Two frames after the swap, so any shift it caused has been reported.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    expect(await page.evaluate(() => (window as unknown as { __shift: number }).__shift), 'cumulative layout shift').toBe(0)
    expect(Math.abs((await inputTop()) - before), 'the typing box stays put').toBeLessThan(1)
  }
  expect(seen.size, 'two loads showed different passages').toBe(2)
  expect(worker, 'no Worker request from the practice page').toEqual([])
})
