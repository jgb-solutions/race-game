import { useI18n } from '@/lib/i18n'

/**
 * The start of a race, drawn over the track: three red lights and a big "3", "2", "1", a second
 * each, then green and "Go!". `step` is 0 before the first light, 1 to 3 for the reds and 4 at
 * green. Each number is keyed, so its pop plays again on every step (none with reduced motion,
 * globals.css). Screen readers hear the steps from the page's own status line, so this is hidden
 * from them.
 */
export function StartLights({ step }: { step: number }) {
  const { t } = useI18n()
  if (step <= 0) return null
  const go = step >= 4
  return (
    <div className="start-lights" aria-hidden="true">
      <span key={step} className="count" data-go={go || undefined}>
        {go ? t('practice.go') : 4 - step}
      </span>
      <div className="lights">
        {[1, 2, 3].map((i) => (
          <span key={i} className="light" data-on={go ? 'green' : step >= i ? 'red' : undefined} />
        ))}
      </div>
    </div>
  )
}

/** What the status line says for each step, for screen readers: "3", "2", "1", "Go!". */
export function countdownStatus(step: number, t: ReturnType<typeof useI18n>['t']): string {
  if (step >= 4) return t('practice.go')
  if (step >= 1) return String(4 - step)
  return t('practice.getReady')
}
