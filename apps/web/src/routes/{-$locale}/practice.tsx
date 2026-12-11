import { createFileRoute, useLocation } from '@tanstack/react-router'
import { localizedPath } from '@race/core/locales'
import { absoluteUrl } from '@race/core/site'
import { PracticeRace } from '@/components/race/PracticeRace'
import { ShareButtons } from '@/components/ShareButtons'
import { i18nOf, useI18n } from '@/lib/i18n'
import { breadcrumbs, seo } from '@/lib/seo'
import { getRaceText } from '@/server/race'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** Set by "Start" links to this page: the race starts at once, with no second click. */
    autoStart?: boolean
  }
}

export const Route = createFileRoute('/{-$locale}/practice')({
  // A passage in the page's language, picked afresh on each visit.
  loader: ({ context }) => getRaceText({ data: { locale: context.i18n.locale } }),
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
  const text = Route.useLoaderData()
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
        nextText={(avoid) => getRaceText({ data: { locale, avoid } })}
        autoStart={autoStart}
        // Clear the flag once started, so a reload or Back waits for the player. Not a navigation:
        // that would run the loader again and swap the passage during the countdown.
        onAutoStarted={() => window.history.replaceState({ ...window.history.state, autoStart: undefined }, '')}
      />
      <ShareButtons className="mt-12" url={absoluteUrl(localizedPath('/practice', locale))} title={t('practice.title')} />
    </>
  )
}
