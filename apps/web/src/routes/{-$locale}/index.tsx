import { createFileRoute, Link } from '@tanstack/react-router'
import { localizedPath } from '@race/core/locales'
import type { MessageKey } from '@race/core/i18n'
import { absoluteUrl, SITE } from '@race/core/site'
import { type CSSProperties, useState } from 'react'
import { AdSlot } from '@/components/AdSlot'
import { Icon, type IconName } from '@/components/Icon'
import { MoreFromJgbRow } from '@/components/MoreFromJgbRow'
import { CreateRoomButton } from '@/components/race/CreateRoomButton'
import { type Lane, Track } from '@/components/race/Track'
import { ShareButtons } from '@/components/ShareButtons'
import { i18nOf, localeParams, useI18n } from '@/lib/i18n'
import { faqPage, seo, website } from '@/lib/seo'

/** The questions on the page, in order; the FAQPage data is built from the same keys. */
const FAQ = [
  ['home.q1', 'home.a1'],
  ['home.q2', 'home.a2'],
  ['home.q3', 'home.a3'],
  ['home.q4', 'home.a4'],
  ['home.q5', 'home.a5'],
  ['home.q6', 'home.a6'],
] as const satisfies readonly (readonly [MessageKey, MessageKey])[]

export const Route = createFileRoute('/{-$locale}/')({
  head: ({ match }) => {
    const { t, locale } = i18nOf(match.context.i18n)
    return seo({
      title: t('home.title'),
      description: t('home.description'),
      path: '/',
      locale,
      jsonLd: [website(locale), faqPage(FAQ.map(([q, a]) => ({ question: t(q), answer: t(a) })))],
    })
  },
  component: Home,
})

const STEPS = [
  { icon: 'flag', color: 'var(--color-car-rookie)', title: 'home.step1Title', body: 'home.step1' },
  { icon: 'target', color: 'var(--color-car-cruiser)', title: 'home.step2Title', body: 'home.step2' },
  { icon: 'ghost', color: 'var(--color-sun)', title: 'home.step3Title', body: 'home.step3' },
] as const satisfies readonly { icon: IconName; color: string; title: MessageKey; body: MessageKey }[]

const FEATURES = [
  { icon: 'ghost', color: 'var(--color-car-ghost)', title: 'home.ghostTitle', body: 'home.ghost' },
  { icon: 'zap', color: 'var(--color-car-rocket)', title: 'home.botsTitle', body: 'home.bots' },
  { icon: 'timer', color: 'var(--color-car-rookie)', title: 'home.statsTitle', body: 'home.stats' },
  { icon: 'users', color: 'var(--color-car-cruiser)', title: 'home.roomsTitle', body: 'home.rooms' },
  { icon: 'palette', color: 'var(--color-sun)', title: 'home.themesTitle', body: 'home.themes' },
  { icon: 'volume', color: 'var(--color-accent-1)', title: 'home.soundTitle', body: 'home.sound' },
  { icon: 'globe', color: 'var(--color-car-rookie)', title: 'home.languagesTitle', body: 'home.languages' },
  { icon: 'phone', color: 'var(--color-car-cruiser)', title: 'home.phoneTitle', body: 'home.phone' },
] as const satisfies readonly { icon: IconName; color: string; title: MessageKey; body: MessageKey }[]

/** The planned features still being built: each one leaves this list when it ships. */
const NEXT = [
  { icon: 'flag', title: 'home.dailyTitle', body: 'home.daily' },
  { icon: 'keyboard', title: 'home.textOptionsTitle', body: 'home.textOptions' },
  { icon: 'sparkles', title: 'home.levelsTitle', body: 'home.levels' },
  { icon: 'target', title: 'home.progressTitle', body: 'home.progress' },
  { icon: 'users', title: 'home.emotesTitle', body: 'home.emotes' },
  { icon: 'palette', title: 'home.garageTitle', body: 'home.garage' },
  { icon: 'trophy', title: 'home.leaderboardsTitle', body: 'home.leaderboards' },
] as const satisfies readonly { icon: IconName; title: MessageKey; body: MessageKey }[]

/** A round icon tile in a car colour, outlined like the cars. */
function Badge({ icon, color }: { icon: IconName; color: string }) {
  return (
    <span
      className="grid size-11 shrink-0 place-items-center rounded-xl border-2 border-edge text-ink shadow-[2px_2px_0_var(--color-shadow)]"
      style={{ background: color }}
    >
      <Icon name={icon} />
    </span>
  )
}

function Home() {
  const { t, locale } = useI18n()
  const [paused, setPaused] = useState(false)
  // A race on a loop (globals.css, "The home page's race"): you (red) win, your ghost is close behind.
  const lanes: Lane[] = [
    { id: 'you', label: t('practice.you'), color: 'var(--color-brand)', you: true },
    { id: 'ghost', label: t('practice.ghost'), color: 'var(--color-car-ghost)', ghost: true },
    { id: 'rookie', label: t('practice.rookie'), color: 'var(--color-car-rookie)' },
    { id: 'cruiser', label: t('practice.cruiser'), color: 'var(--color-car-cruiser)' },
    { id: 'rocket', label: t('practice.rocket'), color: 'var(--color-car-rocket)' },
  ]

  return (
    <>
      <section className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center mb-16">
        <div>
          <h1 className="display text-5xl sm:text-6xl mb-4 text-balance">{t('home.heading')}</h1>
          <p className="text-muted text-lg mb-7 max-w-xl text-pretty">{t('home.lead')}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link to="/{-$locale}/practice" params={localeParams(locale)} state={{ autoStart: true }} className="btn btn-lg text-xl px-8">
              <Icon name="play" />
              {t('home.cta')}
            </Link>
            <span className="text-sm font-semibold text-muted">{t('home.ctaHint')}</span>
          </div>
        </div>
        <div className="hero-race relative" data-paused={paused || undefined}>
          <div aria-hidden="true">
            <Track lanes={lanes} />
          </div>
          <button
            type="button"
            className="hero-race-toggle"
            aria-pressed={paused}
            aria-label={paused ? t('home.playCars') : t('home.pauseCars')}
            title={paused ? t('home.playCars') : t('home.pauseCars')}
            onClick={() => setPaused((p) => !p)}
          >
            <Icon name={paused ? 'play' : 'pause'} size={18} />
          </button>
        </div>
      </section>

      <section className="mb-16" aria-labelledby="modes-heading">
        <h2 id="modes-heading" className="display text-3xl mb-6">
          {t('home.modesHeading')}
        </h2>
        <div className="grid gap-5 md:grid-cols-3">
          <article className="mode-card" style={{ '--mode': 'var(--color-sun)' } as CSSProperties}>
            <Badge icon="ghost" color="var(--color-chip)" />
            <h3 className="display text-2xl">{t('home.practiceTitle')}</h3>
            <p className="grow">{t('home.practiceBody')}</p>
            <Link to="/{-$locale}/practice" params={localeParams(locale)} className="btn">
              <Icon name="play" size={18} />
              {t('home.practiceCta')}
            </Link>
          </article>
          <article className="mode-card" style={{ '--mode': 'var(--color-car-rookie)' } as CSSProperties}>
            <Badge icon="users" color="var(--color-chip)" />
            <h3 className="display text-2xl">{t('home.friendsTitle')}</h3>
            <p className="grow">{t('home.friendsBody')}</p>
            <CreateRoomButton className="btn" />
          </article>
          <article className="mode-card" style={{ '--mode': 'var(--color-car-cruiser)' } as CSSProperties}>
            <Badge icon="globe" color="var(--color-chip)" />
            <h3 className="display text-2xl">{t('home.publicTitle')}</h3>
            <p className="grow">{t('home.publicBody')}</p>
            <p className="soon-badge">
              <Icon name="sparkles" size={18} />
              {t('home.soon')}
            </p>
          </article>
        </div>
      </section>

      <AdSlot className="mb-16" />

      <section className="mb-16" aria-labelledby="how-heading">
        <h2 id="how-heading" className="display text-3xl mb-6">
          {t('home.howHeading')}
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="card p-5">
              <div className="mb-3 flex items-center gap-3">
                <Badge icon={step.icon} color={step.color} />
                <span className="display text-2xl text-muted">{i + 1}</span>
              </div>
              <h3 className="font-bold text-lg mb-1">{t(step.title)}</h3>
              <p className="text-muted">{t(step.body)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mb-16" aria-labelledby="features-heading">
        <h2 id="features-heading" className="display text-3xl mb-6">
          {t('home.featuresHeading')}
        </h2>
        <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <li key={feature.title} className="flex gap-3">
              <Badge icon={feature.icon} color={feature.color} />
              <div>
                <h3 className="font-bold mb-1">{t(feature.title)}</h3>
                <p className="text-muted text-sm">{t(feature.body)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-16" aria-labelledby="next-heading">
        <h2 id="next-heading" className="display text-3xl mb-2">
          {t('home.nextHeading')}
        </h2>
        <p className="text-muted mb-6">{t('home.nextLead')}</p>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {NEXT.map((item) => (
            <li key={item.title} className="next-card">
              <Badge icon={item.icon} color="var(--color-chip)" />
              <div>
                <h3 className="font-bold mb-1">{t(item.title)}</h3>
                <p className="text-muted text-sm">{t(item.body)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <AdSlot className="mb-16" />

      <section className="mb-16 grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        <div aria-labelledby="about-heading">
          <h2 id="about-heading" className="display text-3xl mb-4">
            {t('home.aboutHeading')}
          </h2>
          <div className="space-y-4 text-muted max-w-prose">
            <p>{t('home.about1')}</p>
            <p>{t('home.about2')}</p>
          </div>
        </div>
        <div aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="display text-3xl mb-4">
            {t('home.faqHeading')}
          </h2>
          <div className="space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="faq">
                <summary>
                  <span>{t(q)}</span>
                  <Icon name="chevron-right" size={18} className="faq-chevron" />
                </summary>
                <p>{t(a)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <AdSlot className="mb-16" />

      <MoreFromJgbRow />

      <ShareButtons className="mt-10" url={absoluteUrl(localizedPath('/', locale))} title={SITE.name} />
    </>
  )
}
