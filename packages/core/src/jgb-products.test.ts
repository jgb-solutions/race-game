import { describe, expect, it } from 'bun:test'
import { byCategory, iconPath, JGB_PRODUCTS, otherJgbProducts, parseProductsFeed } from './jgb-products'

const product = { id: 'a', name: 'A', tagline: 'Does A', url: 'https://a.example/', kind: 'web-app' as const }

describe('parseProductsFeed', () => {
  it('accepts a version 1 feed; category and icon fall back when missing', () => {
    expect(parseProductsFeed({ version: 1, products: [product] })).toEqual([{ ...product, category: 'Apps', icon: null, app: null }])
    const full = { ...product, category: 'Tools', icon: 'https://jgb.solutions/assets/images/products/a.svg', app: null }
    expect(parseProductsFeed({ version: 1, products: [full] })).toEqual([full])
    expect(parseProductsFeed({ version: 1, products: [{ ...full, icon: 'http://x/a.svg' }] })[0]?.icon).toBeNull()
  })

  it('reads the optional app, treating a malformed one as none', () => {
    const app = { scheme: 'musivo', ios: 'solutions.jgb.musivo', android: 'solutions.jgb.musivo', appStore: null, googlePlay: null }
    expect(parseProductsFeed({ version: 1, products: [{ ...product, app }] })[0]?.app).toEqual(app)
    const published = { ...app, appStore: 'https://apps.apple.com/app/id1', googlePlay: 'https://evil.example/x' }
    expect(parseProductsFeed({ version: 1, products: [{ ...product, app: published }] })[0]?.app).toEqual({
      ...app,
      appStore: 'https://apps.apple.com/app/id1',
    })
    expect(parseProductsFeed({ version: 1, products: [{ ...product, app: { ...app, scheme: 'javascript:' } }] })[0]?.app).toBeNull()
    expect(parseProductsFeed({ version: 1, products: [{ ...product, app: 'musivo' }] })[0]?.app).toBeNull()
  })

  it('finds the saved icon and groups products by category in feed order', () => {
    expect(iconPath({ id: 'a', icon: 'https://jgb.solutions/x/a.png' })).toBe('/jgb-products/a.png')
    expect(iconPath({ id: 'a', icon: null })).toBeNull()
    const [a, b, c] = parseProductsFeed({
      version: 1,
      products: [
        { ...product, id: 'a', category: 'Games' },
        { ...product, id: 'b', category: 'Tools' },
        { ...product, id: 'c', category: 'Games' },
      ],
    })
    expect(byCategory([a!, b!, c!])).toEqual([
      { category: 'Games', products: [a, c] },
      { category: 'Tools', products: [b] },
    ])
  })

  it('rejects other versions, missing fields, unknown kinds and non-https URLs', () => {
    expect(() => parseProductsFeed({ version: 2, products: [] })).toThrow()
    expect(() => parseProductsFeed({ version: 1, products: [{ ...product, name: '' }] })).toThrow()
    expect(() => parseProductsFeed({ version: 1, products: [{ ...product, kind: 'tv' }] })).toThrow()
    expect(() => parseProductsFeed({ version: 1, products: [{ ...product, url: 'http://a.example/' }] })).toThrow()
    expect(() => parseProductsFeed(null)).toThrow()
  })
})

describe('JGB_PRODUCTS', () => {
  it('leaves the current product out of its own "more" list', () => {
    const first = JGB_PRODUCTS[0]
    expect(first).toBeDefined()
    if (first) expect(otherJgbProducts(first.id).some((p) => p.id === first.id)).toBe(false)
  })
})
