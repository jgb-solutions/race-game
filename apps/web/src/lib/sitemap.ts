import { alternates, LOCALES, localizedPath } from '@race/core/locales'
import { absoluteUrl, SITE } from '@race/core/site'

/**
 * Every page in sitemap.xml (each in every language), with the date its content last changed (YYYY-MM-DD). Search engines
 * use lastmod to decide what to recrawl: add each new page here, and bump its date when its text
 * changes. Pages built from data (products, articles…) add their own entries with their real dates.
 */
export const SITEMAP_PAGES: { path: string; lastmod: string }[] = [
  { path: '/', lastmod: '2026-12-09' },
  { path: '/practice', lastmod: '2026-12-09' },
  { path: '/privacy', lastmod: '2026-12-09' },
]

/** Each page in every language, each entry naming all of its languages (Google's hreflang in sitemaps). */
export function sitemapXml(pages = SITEMAP_PAGES): string {
  const urls = pages.flatMap(({ path, lastmod }) => {
    const links = alternates(path, SITE.url)
      .map(({ hreflang, href }) => `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}"/>`)
      .join('')
    return LOCALES.map(
      (locale) => `  <url><loc>${absoluteUrl(localizedPath(path, locale))}</loc><lastmod>${lastmod}</lastmod>${links}</url>`,
    )
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
}
