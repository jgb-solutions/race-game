import { LOCALES, localizedPath } from '@race/core/locales'

/**
 * Every page people can land on. The accessibility, phone-layout and SEO tests run on each one:
 * add every new page (one example per page type, e.g. one product page) here. Paths are the English
 * ones (no language prefix): the tests run each page in every language (`localizedPages` below).
 */
export const PAGES = ['/', '/practice', '/privacy']

/** Each page in each language: '/privacy', '/fr/privacy', '/es/privacy', '/ht/privacy'. */
export const LOCALIZED_PAGES = PAGES.flatMap((path) => LOCALES.map((locale) => ({ path, locale, url: localizedPath(path, locale) })))
