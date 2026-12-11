import { createFileRoute, notFound } from '@tanstack/react-router'
import { localizedPath } from '@race/core/locales'
import { parseRoomCode } from '@race/core/race/room-code'
import { absoluteUrl } from '@race/core/site'
import { LiveRace } from '@/components/race/LiveRace'
import { i18nOf, useI18n } from '@/lib/i18n'
import { seo } from '@/lib/seo'

/**
 * A private friend room, joined by its link. Rooms come and go, so the page is never indexed; the
 * race itself runs over a WebSocket once the page is in the browser (components/race/LiveRace.tsx).
 */
export const Route = createFileRoute('/{-$locale}/room/$code')({
  loader: ({ params }) => {
    const code = parseRoomCode(params.code)
    if (!code) throw notFound()
    return { code }
  },
  head: ({ match, loaderData }) => {
    const { t, locale } = i18nOf(match.context.i18n)
    return seo({
      title: t('room.title'),
      description: t('room.description'),
      path: `/room/${loaderData?.code ?? ''}`,
      locale,
      noindex: true,
    })
  },
  component: RoomPage,
})

function RoomPage() {
  const { code } = Route.useLoaderData()
  const { t, locale } = useI18n()
  return (
    <>
      <header className="mb-6">
        <h1 className="display text-4xl sm:text-5xl mb-2 text-balance">{t('room.heading')}</h1>
      </header>
      {/* A fresh race for each room: leaving one room for another starts clean. */}
      <LiveRace key={code} code={code} url={absoluteUrl(localizedPath(`/room/${code}`, locale))} />
    </>
  )
}
