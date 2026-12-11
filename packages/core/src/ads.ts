import { SITE } from './site'

/**
 * AdSense (docs/LESSONS.md, "Ads (AdSense)"): the JGB Solutions account, shared with its other apps.
 * Turned on for launch: the `google-adsense-account` meta tag
 * (routes/__root.tsx), AdSense's origins (security-headers.ts), the privacy policy's Ads section and
 * public/ads.txt came in the same change. Ads never show while typing or during a race: only on the
 * home page and the results.
 */
export const ADSENSE = {
  /** 'ca-pub-…'. Empty: no ads anywhere. */
  client: 'ca-pub-1452812638164042' as string,
  /** The display unit's slot ID. */
  displaySlot: '5309429661' as string,
  /** The Multiplex unit's slot ID (the grid at the end of long pages); empty: a display ad there. */
  multiplexSlot: '' as string,
}

/** Ads load only on the production host, with an account: previews, localhost and E2E show the empty box. */
export function showsAds(hostname: string): boolean {
  return ADSENSE.client !== '' && hostname === new URL(SITE.url).hostname
}
