import { useSyncExternalStore } from 'react'
import { useT } from '@/lib/i18n'
import { applyTheme, currentTheme, DEFAULT_THEME, subscribeTheme, type Theme, THEMES } from '@/lib/themes'
import { Car } from './race/Car'
import { Icon } from './Icon'

/**
 * The look picker in the header: a button that opens a small panel (the browser's own popover, so it
 * closes on Escape or a tap outside with no script of ours) with a live swatch per theme. Each
 * swatch carries its theme's `data-theme`, so it shows that theme's real track and car colours.
 */
export function ThemePicker() {
  const t = useT()
  // The saved theme is on <html> before React starts (THEME_SCRIPT); the server renders the default.
  const theme = useSyncExternalStore(subscribeTheme, currentTheme, () => DEFAULT_THEME)
  const pick = (next: Theme) => applyTheme(next)

  return (
    <>
      <button type="button" className="icon-btn" popoverTarget="theme-picker" aria-label={t('theme.button')} title={t('theme.button')}>
        <Icon name="palette" />
      </button>
      <div id="theme-picker" popover="auto" className="theme-picker card" aria-labelledby="theme-picker-title">
        <h2 id="theme-picker-title" className="display mb-3 text-lg">
          {t('theme.title')}
        </h2>
        <ul className="grid grid-cols-2 gap-3">
          {THEMES.map((id) => (
            <li key={id}>
              <button type="button" className="theme-option" aria-pressed={theme === id} onClick={() => pick(id)}>
                <span className="theme-swatch" data-theme={id} aria-hidden="true">
                  <span className="theme-swatch-track">
                    <span className="theme-swatch-car">
                      <Car />
                    </span>
                  </span>
                  <span className="theme-swatch-text">
                    <span className="done">Aa</span> <span className="current">Bb</span> Cc
                  </span>
                </span>
                <span className="theme-option-name">{t(`theme.${id}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
