import { useEffect } from 'react'

const token = import.meta.env.VITE_CF_ANALYTICS_TOKEN as string | undefined
const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js'

/**
 * Cloudflare Web Analytics (cookieless page views and Core Web Vitals), in production builds only
 * and only when VITE_CF_ANALYTICS_TOKEN is set (Cloudflare dashboard → Web Analytics → add site).
 *
 * The beacon is added after hydration rather than rendered into the HTML: the prerendered pages
 * can't carry a nonce (scripts/finish-static.ts), and a script added by our own trusted bundle is
 * allowed by 'strict-dynamic' on every page, prerendered or not, with nothing for React to compare.
 */
export function VisitorMetrics() {
  useEffect(() => {
    if (!import.meta.env.PROD || !token || document.querySelector(`script[src="${BEACON}"]`)) return
    const script = document.createElement('script')
    script.defer = true
    script.src = BEACON
    script.dataset.cfBeacon = JSON.stringify({ token, spa: true })
    document.head.appendChild(script)
  }, [])
  return null
}
