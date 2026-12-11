import { createFileRoute, useLocation } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { type Locale, localizedPath } from '@race/core/locales'
import { longestOf } from '@race/core/race/pick'
import { textsFor } from '@race/core/race/texts'
import { absoluteUrl } from '@race/core/site'
import { PracticeRace } from '@/components/race/PracticeRace'
import { ShareButtons } from '@/components/ShareButtons'
import { i18nOf, useI18n } from '@/lib/i18n'
import { breadcrumbs, seo } from '@/lib/seo'
import { loadTexts, nextText } from '@/lib/race-texts'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Set by "Start" links to this page: the race starts at once, with no second click. */
    autoStart?: boolean
  }
}

/**
 * The page's first passage. The page is prerendered (a static file, no Worker run), so the build
 * puts the language's longest passage in the HTML, for search engines and visitors without
 * JavaScript, and the browser swaps in a random one after load (`pickAfterLoad`, in a box that keeps
 * its height). Opened from a link in the app, the browser picks it from the language's static
 * passage file before the page shows.
 */
const firstText = createIsomorphicFn()
  .server((locale: Locale) => ({ text: longestOf(textsFor(locale)), built: true }))
  .client(async (locale: Locale) => ({ text: await nextText(locale), built: false }))

export const Route = createFileRoute('/{-$locale}/practice')({
  loader: ({ context }) => firstText(context.i18n.locale),
  head: ({ match }) => {
    const { t, locale } = i18nOf(match.context.i18n)
    return seo({
      title: t('practice.title'),
      description: t('practice.description'),
      path: '/practice',
      locale,
      jsonLd: [
        breadcrumbs([
          { name: t('nav.home'), path: localizedPath('/', locale) },
          { name: t('practice.heading'), path: localizedPath('/practice', locale) },
        ]),
      ],
    })
  },
  component: Practice,
})

function Practice() {
  const { text, built } = Route.useLoaderData()
  const autoStart = useLocation({ select: (location) => location.state.autoStart === true })
  const { t, locale } = useI18n()
  return (
    <>
      <header className="mb-6">
        <h1 className="display text-4xl sm:text-5xl mb-2 text-balance">{t('practice.heading')}</h1>
        <p className="text-muted">{t('practice.lead')}</p>
      </header>
      <PracticeRace
        key={text.id}
        text={text}
        nextText={(avoid) => nextText(locale, avoid)}
        pickAfterLoad={built ? () => loadTexts(locale) : undefined}
        autoStart={autoStart}
        // Clear the flag once started, so a reload or Back waits for the player. Not a navigation:
        // that would run the loader again and swap the passage during the countdown.
        onAutoStarted={() => window.history.replaceState({ ...window.history.state, autoStart: undefined }, '')}
      />
      <ShareButtons className="mt-12" url={absoluteUrl(localizedPath('/practice', locale))} title={t('practice.title')} />
    </>
  )
}
