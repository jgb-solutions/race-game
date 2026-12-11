/**
 * Makes the share images (1200×630 JPEG) shown when a page is shared on WhatsApp, Facebook,
 * Instagram DMs, X or iMessage, into public/og/. Each card is an HTML layout in the site's colors,
 * rendered by the Chromium that Playwright installs for the E2E tests.
 *
 *   bun run share-images
 *
 * Then set SITE.shareImage to '/og/home.jpg' and pass `image: '/og/<file>.jpg'` to seo() on the
 * pages that have their own card. Design the cards for the brand: logo, real photos, page title,
 * domain. Commit the images (production builds don't run a browser), and run this again after
 * changing a page, product or photo. e2e/seo.spec.ts checks every page's image loads.
 */
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SITE } from '@race/core/site'

const web = fileURLToPath(new URL('..', import.meta.url))
const out = join(web, 'public/og')
const domain = new URL(SITE.url).host

type Card = {
  /** File name in public/og, without .jpg. */
  file: string
  eyebrow?: string
  title: string
  text: string
  /** Optional photo under public/, shown on the right. */
  image?: string
}

/** One card per page worth sharing. Add products, articles… here (or build the list from content). */
const CARDS: Card[] = [{ file: 'home', title: SITE.name, text: SITE.description }]

/** Files become data: URIs, so the card renders with no server and no file:// restrictions. */
function dataUri(path: string): string {
  const type = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[extname(path)]
  return `data:${type ?? 'application/octet-stream'};base64,${readFileSync(join(web, 'public', path)).toString('base64')}`
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

function render(card: Card): string {
  const size = card.title.length > 30 ? 58 : card.title.length > 18 ? 68 : 80
  const photo = card.image
    ? `<div style="width:520px;padding:40px 40px 40px 0;display:flex"><div style="flex:1;border-radius:28px;background:url(${dataUri(card.image)}) center/cover"></div></div>`
    : ''
  // Colors match the @theme tokens in src/styles/globals.css: change both together.
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0 }
  body { width: 1200px; height: 630px; overflow: hidden; display: flex; color: oklch(92% 0.01 265);
    font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
    background: radial-gradient(circle at 80% 30%, oklch(72% 0.17 60 / 0.25), transparent 55%), oklch(16% 0.03 265) }
  .text { flex: 1; padding: 64px; display: flex; flex-direction: column; justify-content: center; gap: 24px }
  .eyebrow { font-size: 22px; font-weight: 600; letter-spacing: .2em; text-transform: uppercase; color: oklch(72% 0.17 60) }
  h1 { font-size: ${size}px; font-weight: 900; line-height: 1.05 }
  p { font-size: 28px; line-height: 1.35; color: oklch(75% 0.02 265) }
  .domain { margin-top: 12px; font-size: 24px; font-weight: 600 }
  </style></head><body>
  <div class="text">${card.eyebrow ? `<div class="eyebrow">${escape(card.eyebrow)}</div>` : ''}<h1>${escape(card.title)}</h1><p>${escape(card.text)}</p><div class="domain">${escape(domain)}</div></div>
  ${photo}</body></html>`
}

mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
for (const card of CARDS) {
  await page.setContent(render(card), { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(out, `${card.file}.jpg`), type: 'jpeg', quality: 82 })
}
await browser.close()
console.log(`Made ${CARDS.length} share image(s) in public/og`)
