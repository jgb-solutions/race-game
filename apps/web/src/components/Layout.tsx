import { Link } from '@tanstack/react-router'
import { lazy, Suspense, useRef } from 'react'
import { byCategory, iconPath, otherJgbProducts } from '@race/core/jgb-products'
import { SITE } from '@race/core/site'
import { localeParams, useI18n } from '@/lib/i18n'
import { Icon } from './Icon'
import { JgbSolutionsLogo } from './JgbSolutionsLogo'
import { LanguageSwitcher } from './LanguageSwitcher'
import { NAV, type NavItem, PHONE_NAV_MAX } from './nav'
import { ThemePicker } from './ThemePicker'

/**
 * The language offer shows only after the page is up (it reads the browser's languages), so its code
 * loads separately instead of weighing on every page's first download (the shell budget, check:bundle).
 */
const LanguageOffer = lazy(() => import('./LanguageOffer').then((m) => ({ default: m.LanguageOffer })))

/**
 * Page frame: a skip link, the header, main content and the footer. The footer ends like every JGB
 * Solutions product: "More from JGB Solutions" (the shared products feed, see core/jgb-products)
 * and "A product of JGB Solutions" with the company logo. Add the site's own sections to the header
 * and footer as the project grows (docs/LESSONS.md, "Text pages and the footer").
 */
export function Layout({ children }: { children: React.ReactNode }) {
  const { t, locale } = useI18n()
  return (
    <div className="min-h-screen flex flex-col">
      {/* Offers the browser's language when it isn't the page's (never a redirect). */}
      <Suspense fallback={null}>
        <LanguageOffer />
      </Suspense>
      {/* First stop for keyboard users: jumps past the header (hidden until focused). */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-black"
      >
        {t('layout.skipToContent')}
      </a>
      <header className="border-b-2 border-edge bg-surface">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between gap-4">
          <Link to="/{-$locale}" params={localeParams(locale)} className="display inline-flex min-h-11 items-center gap-2.5 text-[1.75rem]">
            {/* The site's mark (public/favicon.svg), tilted like a car taking off. */}
            <img
              src="/favicon.svg"
              alt=""
              width={32}
              height={32}
              className="size-8 -rotate-12 drop-shadow-[2px_2px_0_var(--color-shadow)]"
            />
            {SITE.name}
          </Link>
          <div className="flex items-center gap-3">
            {NAV.length > 1 && <DesktopNav />}
            <ThemePicker />
            {/* Account island: empty while there are no accounts. The page HTML is prerendered and the
                same for everyone, so sign-in state will be filled in here on the client, never on the server. */}
            <div data-slot="account" className="contents" />
          </div>
        </div>
        {NAV.length > 1 && <PhoneNav />}
      </header>
      <main id="main" tabIndex={-1} className="flex-1 mx-auto w-full max-w-5xl px-4 py-10 outline-none">
        {children}
      </main>
      {/* The finish line: a chequered strip, then the JGB products on a card and the site's own links. */}
      <footer className="footer">
        <div className="mx-auto max-w-5xl px-4 pt-10 pb-10">
          <nav aria-labelledby="footer-jgb" className="card p-5 sm:p-7">
            <h2 id="footer-jgb" className="display mb-6 text-2xl sm:text-[1.75rem]">
              {t('layout.moreFromJgb')}
            </h2>
            {/* One column per kind of product, each product as its icon and name; two columns on phones.
                The feed id of this product leaves it out of its own list. */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
              {byCategory(otherJgbProducts('race')).map(({ category, products }, index) => (
                <div key={category} className="min-w-0">
                  <h3 className="footer-tag" style={{ '--tag': TAG_COLORS[index % TAG_COLORS.length] } as React.CSSProperties}>
                    {category}
                  </h3>
                  <ul className="mt-3">
                    {products.map((product) => {
                      const icon = iconPath(product)
                      return (
                        <li key={product.id}>
                          <a href={product.url} target="_blank" rel="noopener" title={product.tagline} className="footer-product">
                            {icon ? (
                              <img src={icon} alt="" width={28} height={28} loading="lazy" className="footer-product-icon" />
                            ) : (
                              <span aria-hidden="true" className="footer-product-icon" />
                            )}
                            {/* Text beside an element that can change stays in its own element (page translation, LESSONS.md). */}
                            <span className="min-w-0 leading-tight">{product.name}</span>
                          </a>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </nav>
          <div className="mt-8 flex flex-col-reverse items-center gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col items-center gap-3 text-sm sm:items-start">
              <div className="flex flex-wrap items-center justify-center gap-x-4">
                <span className="display text-lg">
                  © <span suppressHydrationWarning>{new Date().getFullYear()}</span> {SITE.name}
                </span>
                <Link to="/{-$locale}/privacy" params={localeParams(locale)} className="footer-link">
                  {t('layout.privacy')}
                </Link>
              </div>
              <LanguageSwitcher className="footer-languages" />
            </div>
            <a href="https://jgb.solutions" target="_blank" rel="noopener" aria-label={t('layout.productOfJgb')} className="footer-maker">
              <span className="text-xs font-extrabold text-muted">{t('layout.productOf')}</span>
              <JgbSolutionsLogo className="h-6 w-auto text-text" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}

/** The category tags' colours, in turn: the theme's candy colours, so every theme keeps its own. */
const TAG_COLORS = [
  'var(--color-accent-1)',
  'var(--color-accent-2)',
  'var(--color-accent-3)',
  'var(--color-car-rocket)',
  'var(--color-car-ghost)',
]

const linkActive = (item: NavItem) => ({ exact: item.to === '/{-$locale}' })

/** From the sm breakpoint up: the sections to the right of the name, icon and label, 44 px tall. */
function DesktopNav() {
  const { t, locale } = useI18n()
  return (
    <nav aria-label={t('layout.mainNav')} className="hidden sm:block">
      <ul className="flex items-center gap-1">
        {NAV.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              params={localeParams(locale)}
              activeOptions={linkActive(item)}
              className="nav-link inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted hover:text-text"
              style={{ '--nav-color': item.color } as React.CSSProperties}
            >
              <Icon name={item.icon} size={18} />
              {t(item.labelKey)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * Under sm: one row under the header with an equal column per section, so every section shows on a
 * phone (docs/LESSONS.md, "Lists, images and navigation"). Up to PHONE_NAV_MAX cells; with more
 * sections, the last cell is "More" and opens the rest in a native <dialog>.
 */
function PhoneNav() {
  const { t, locale } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const overflow = NAV.length > PHONE_NAV_MAX
  const shown = overflow ? NAV.slice(0, PHONE_NAV_MAX - 1) : NAV
  const rest = overflow ? NAV.slice(PHONE_NAV_MAX - 1) : []
  const cell = 'nav-cell flex min-h-12 flex-col items-center justify-center gap-1 px-1 text-xs font-medium text-muted'
  return (
    <nav aria-label={t('layout.mainNav')} className="border-t border-line sm:hidden">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${shown.length + (overflow ? 1 : 0)}, minmax(0, 1fr))` }}>
        {shown.map((item) => (
          <li key={item.to}>
            <Link
              to={item.to}
              params={localeParams(locale)}
              activeOptions={linkActive(item)}
              className={cell}
              style={{ '--nav-color': item.color } as React.CSSProperties}
            >
              <Icon name={item.icon} size={20} />
              <span className="max-w-full truncate">{t(item.shortLabelKey ?? item.labelKey)}</span>
            </Link>
          </li>
        ))}
        {overflow && (
          <li>
            <button type="button" className={`${cell} w-full`} onClick={() => dialog.current?.showModal()}>
              <Icon name="more" size={20} />
              <span>{t('layout.more')}</span>
            </button>
          </li>
        )}
      </ul>
      {overflow && (
        <dialog
          ref={dialog}
          aria-label={t('layout.moreSections')}
          className="nav-dialog"
          onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        >
          <div className="flex items-center justify-between px-4 pt-4">
            <p className="font-bold">{t('layout.more')}</p>
            <button
              type="button"
              className="inline-flex size-11 items-center justify-center rounded-full"
              aria-label={t('layout.close')}
              onClick={() => dialog.current?.close()}
            >
              <Icon name="close" />
            </button>
          </div>
          <ul className="p-2">
            {rest.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  params={localeParams(locale)}
                  activeOptions={linkActive(item)}
                  className="nav-link flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold"
                  style={{ '--nav-color': item.color } as React.CSSProperties}
                  onClick={() => dialog.current?.close()}
                >
                  <Icon name={item.icon} />
                  {t(item.labelKey)}
                </Link>
              </li>
            ))}
          </ul>
        </dialog>
      )}
    </nav>
  )
}
