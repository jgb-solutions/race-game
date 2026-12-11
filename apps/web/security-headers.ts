/**
 * Security headers for every page and API response in production builds. Not used by `vite dev`,
 * whose live reload needs looser rules. How they're applied depends on the host (see
 * src/server.ts).
 *
 * Scripts follow a strict, nonce-based policy (web.dev/articles/strict-csp): every response gets a
 * fresh nonce (`newNonce()`), the server entry hands it to TanStack Start (`handler.fetch(request,
 * { context: { nonce } })`), the router puts it on every script it renders (src/router.tsx), and
 * `'strict-dynamic'` lets those scripts load the rest (the code-split chunks, AdSense, the
 * analytics beacon). Host lists in script-src are then ignored by current browsers, so a script tag
 * we render ourselves needs `nonce={useNonce()}`. `https:` and `'unsafe-inline'` stay only as
 * fallbacks for browsers too old to know nonces; browsers that know them ignore both.
 *
 * When a feature needs another origin (an API, images, frames, ads), add it to the matching
 * directive below or in the server entry's extra sources, and say why. The E2E tests fail on any
 * violation.
 */
export type Csp = Record<string, string[]>

export const baseCsp: Csp = {
  'default-src': ["'self'"],
  // Replaced by the nonce policy below whenever a nonce is given (every production response).
  'script-src': ["'self'", "'unsafe-inline'"],
  // React's style attributes and Tailwind's runtime-free CSS need inline styles; they can't run code.
  'style-src': ["'self'", "'unsafe-inline'"],
  // wsrv.nl: other sites' images resized to the box they fill (src/lib/image.ts).
  'img-src': ["'self'", 'data:', 'blob:', 'https://wsrv.nl'],
  'font-src': ["'self'", 'data:'],
  // Error reports go to our own /api/errors (the Sentry SDK's tunnel), so 'self' covers them.
  'connect-src': ["'self'"],
  'manifest-src': ["'self'"],
  // Ads and Google's consent message are shown in frames from Google domains.
  'frame-src': ['https:'],
  'frame-ancestors': ["'none'"],
  'form-action': ["'self'"],
  'base-uri': ["'self'"],
  'object-src': ["'none'"],
  'upgrade-insecure-requests': [],
}

/** script-src for a response with this nonce: the strict policy, with old browsers' fallbacks last. */
export function nonceScriptSrc(nonce: string): string[] {
  return [`'nonce-${nonce}'`, "'strict-dynamic'", "'self'", 'https:', "'unsafe-inline'"]
}

/**
 * script-src for a prerendered page (scripts/finish-static.ts), which has no response to put a nonce
 * on: the page's own inline scripts are allowed by their sha256 hashes, and 'strict-dynamic' lets them
 * load the rest, exactly like the nonce policy.
 */
export function hashScriptSrc(hashes: string[]): string[] {
  return [...hashes.map((hash) => `'sha256-${hash}'`), "'strict-dynamic'", "'self'", 'https:', "'unsafe-inline'"]
}

/** A fresh nonce per response: 16 random bytes, base64 (CSP's nonce-source grammar). */
export function newNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
}

const NONCE = /^[A-Za-z0-9+/]{16,}={0,2}$/
const SHA256 = /^[A-Za-z0-9+/]{43}=$/

/** Sources this site adds to the base policy, for the Worker's responses and the prerendered pages alike. */
export const SITE_CSP: Csp = {
  // Cloudflare Web Analytics beacon (src/components/VisitorMetrics.tsx). The script itself is trusted
  // through its nonce (or 'strict-dynamic' on prerendered pages); the host stays for browsers too old for nonces.
  'script-src': ['https://static.cloudflareinsights.com'],
  'connect-src': [
    'https://cloudflareinsights.com',
    // AdSense and Google's consent message call many Google ad domains that Google doesn't list
    // (other sites allow the same). Scripts still need the nonce: AdSlot's script is added by
    // our own code and trusted through 'strict-dynamic', so script-src stays strict.
    'https:',
  ],
  // Ads are images from many ad servers.
  'img-src': ['https:'],
  // Ads and Google's consent message bring their own styles and, for the message, Google Fonts.
  'style-src': ['https:'],
  'font-src': ['https:'],
}

/**
 * Merges extra sources into the base policy, e.g. `{ 'connect-src': ['https://api.example.com'] }`.
 * With a nonce or hashes, script-src is the strict policy (extra script-src hosts are kept for old browsers).
 */
export function securityHeaders(extra: Csp = {}, { nonce, hashes }: { nonce?: string; hashes?: string[] } = {}): Record<string, string> {
  if (nonce !== undefined && !NONCE.test(nonce)) throw new Error('securityHeaders: the nonce must be base64 (newNonce())')
  if (hashes?.some((hash) => !SHA256.test(hash))) throw new Error('securityHeaders: each hash must be a base64 sha256 digest')
  if (nonce && hashes) throw new Error('securityHeaders: give a nonce or hashes, not both')
  const csp: Csp = { ...baseCsp }
  if (nonce) csp['script-src'] = nonceScriptSrc(nonce)
  if (hashes) csp['script-src'] = hashScriptSrc(hashes)
  for (const [directive, sources] of Object.entries(extra)) csp[directive] = [...(csp[directive] ?? []), ...sources]
  const policy = Object.entries(csp)
    .map(([directive, sources]) => [directive, ...sources].join(' '))
    .join('; ')
  return {
    'Content-Security-Policy': policy,
    // No other site may show ours in a frame (clickjacking).
    'X-Frame-Options': 'DENY',
    // Browsers must not guess content types.
    'X-Content-Type-Options': 'nosniff',
    // Other sites see only our domain, never the page or the query.
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Features the site never uses are switched off.
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    // HTTPS only for a year, subdomains too (no preload: that list is hard to leave).
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  }
}
