import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Icon } from '@/components/Icon'
import { localeParams, useI18n } from '@/lib/i18n'
import { createRoom } from '@/server/room'

/** Opens a private friend room in the page's language and goes to it. */
export function CreateRoomButton({ className = 'btn btn-lg' }: { className?: string }) {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const open = async () => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      const { code } = await createRoom({ data: { locale } })
      await navigate({ to: '/{-$locale}/room/$code', params: { ...localeParams(locale), code } })
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className={className} onClick={open} aria-busy={busy} aria-disabled={busy}>
        <Icon name="flag" className={busy ? 'animate-pulse motion-reduce:animate-none' : undefined} />
        {busy ? t('room.creating') : t('room.create')}
      </button>
      {failed && (
        <p className="basis-full text-sm text-danger" role="alert">
          {t('room.createFailed')}
        </p>
      )}
    </>
  )
}
