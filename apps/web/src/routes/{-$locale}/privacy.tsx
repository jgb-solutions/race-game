import { createFileRoute } from '@tanstack/react-router'
import { SITE } from '@race/core/site'
import { i18nOf, useT } from '@/lib/i18n'
import { seo } from '@/lib/seo'

export const Route = createFileRoute('/{-$locale}/privacy')({
  head: ({ match }) => {
    const { t, locale } = i18nOf(match.context.i18n)
    return seo({ title: t('privacy.title'), description: t('privacy.description', { site: SITE.name }), path: '/privacy', locale })
  },
  component: Privacy,
})

/** Starting point only: update it (in every language) whenever the site collects, stores or shares anything new. */
function Privacy() {
  const t = useT()
  return (
    <>
      <article className="max-w-2xl space-y-4">
        <h1 className="text-3xl font-black">{t('privacy.title')}</h1>
        <p className="text-muted">{t('privacy.lastUpdated', { date: '2026-12-09' })}</p>
        <p>{t('privacy.intro', { site: SITE.name })}</p>
        <h2 className="text-xl font-bold pt-4">{t('privacy.analyticsHeading')}</h2>
        <p>{t('privacy.analytics')}</p>
        <h2 className="text-xl font-bold pt-4">{t('privacy.errorsHeading')}</h2>
        <p>{t('privacy.errors')}</p>
        <h2 className="text-xl font-bold pt-4">{t('privacy.languageHeading')}</h2>
        <p>{t('privacy.language')}</p>
        <h2 className="text-xl font-bold pt-4">{t('privacy.adsHeading')}</h2>
        <p>{t('privacy.ads1', { site: SITE.name })}</p>
        <p>{t('privacy.ads2')}</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>
            <a
              href="https://policies.google.com/technologies/partner-sites"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              {t('privacy.adsHowLink')}
            </a>
          </li>
          <li>
            <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="underline">
              {t('privacy.adsSettingsLink')}
            </a>
          </li>
        </ul>
        <h2 className="text-xl font-bold pt-4">{t('privacy.deviceHeading')}</h2>
        <p>{t('privacy.device')}</p>
        <h2 className="text-xl font-bold pt-4">{t('privacy.roomsHeading')}</h2>
        <p>{t('privacy.rooms')}</p>
      </article>
    </>
  )
}
