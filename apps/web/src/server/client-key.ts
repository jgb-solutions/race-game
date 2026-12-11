import { env } from 'cloudflare:workers'

/**
 * A key for one visitor, for rate limits: a SHA-256 of their IP, salted with this deploy's version id
 * so the same IP gives a different key after each deploy. The IP itself never leaves this function,
 * and the key is only held in memory by Cloudflare's rate limiter (wrangler.jsonc, "ratelimits"):
 * nothing is written to storage or logs.
 */
export async function clientKey(request: Request): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
  const bytes = new TextEncoder().encode(`${env.CF_VERSION_METADATA.id}:${ip}`)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest.subarray(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}
