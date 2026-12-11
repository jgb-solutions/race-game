import { describe, expect, it } from 'bun:test'
import { ADSENSE, showsAds } from './ads'
import { SITE } from './site'

describe('showsAds', () => {
  const host = new URL(SITE.url).hostname

  it('uses the JGB Solutions account on race.jgb.solutions', () => {
    expect(ADSENSE.client).toBe('ca-pub-1452812638164042')
    expect(ADSENSE.displaySlot).toBe('5309429661')
    expect(host).toBe('race.jgb.solutions')
  })

  it('shows ads on the production host only', () => {
    expect(showsAds('race.jgb.solutions')).toBe(true)
    for (const other of [
      'localhost',
      '127.0.0.1',
      `preview.${host}`,
      'race-web.jgb.workers.dev',
      'jgb.solutions',
      'race.jgb.solutions.evil.com',
    ]) {
      expect(showsAds(other)).toBe(false)
    }
  })

  it('is off without an AdSense account', () => {
    const client = ADSENSE.client
    ADSENSE.client = ''
    try {
      expect(showsAds(host)).toBe(false)
    } finally {
      ADSENSE.client = client
    }
  })
})
