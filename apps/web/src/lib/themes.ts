/**
 * Race's looks. Each theme is only a set of CSS variables (`[data-theme]` in globals.css), so a theme
 * adds no JavaScript: picking one sets `data-theme` on <html> and remembers it in localStorage.
 *
 * The choice is applied before the page paints by THEME_SCRIPT, an inline script in <head> (with the
 * response's CSP nonce). A cookie read during server rendering would make pages differ per visitor,
 * and the edge caches pages for everyone, so the browser applies it instead.
 */
export const THEMES = ['paddock', 'night', 'arcade', 'sunny', 'purple', 'plum'] as const
export type Theme = (typeof THEMES)[number]
export const DEFAULT_THEME: Theme = 'paddock'

/** Each theme's --color-page, for the phone browser's bar (themes.test.ts checks they match). */
export const THEME_PAGE_COLORS: Record<Theme, string> = {
  paddock: '#fff9e9',
  night: '#0b1020',
  arcade: '#12062a',
  sunny: '#e4f5ff',
  purple: '#f1e8ff',
  plum: '#140a1f',
}

const THEME_KEY = 'race.theme'

export const isTheme = (value: unknown): value is Theme => typeof value === 'string' && (THEMES as readonly string[]).includes(value)

const LIVE_COLOR_ID = 'theme-color-live'

/**
 * Runs in <head> before the first paint: the saved theme on <html>, and the browser bar's colour.
 * The colour goes in a meta of its own at the top of <head> (browsers use the first theme-color):
 * changing React's meta would stop it matching on hydration, and React would add a second one.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)}),c=${JSON.stringify(THEME_PAGE_COLORS)};if(t&&t!==${JSON.stringify(DEFAULT_THEME)}&&Object.prototype.hasOwnProperty.call(c,t)){document.documentElement.dataset.theme=t;var m=document.createElement('meta');m.name='theme-color';m.id=${JSON.stringify(LIVE_COLOR_ID)};m.content=c[t];document.head.prepend(m)}}catch(e){}`

/** The browser bar's colour for `theme`, in the script's own meta (React's meta keeps the default). */
function setBarColor(theme: Theme) {
  let meta = document.getElementById(LIVE_COLOR_ID)
  if (theme === DEFAULT_THEME) return meta?.remove()
  if (!meta) {
    meta = document.createElement('meta')
    meta.id = LIVE_COLOR_ID
    meta.setAttribute('name', 'theme-color')
    document.head.insertBefore(meta, document.head.firstChild)
  }
  meta.setAttribute('content', THEME_PAGE_COLORS[theme])
}

export function currentTheme(): Theme {
  if (typeof document === 'undefined') return DEFAULT_THEME
  const theme = document.documentElement.dataset.theme
  return isTheme(theme) ? theme : DEFAULT_THEME
}

const listeners = new Set<() => void>()

/** For useSyncExternalStore: the picker re-renders when the theme changes. */
export function subscribeTheme(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Switches the page to `theme` now and remembers it for the next visit. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement
  if (theme === DEFAULT_THEME) delete root.dataset.theme
  else root.dataset.theme = theme
  setBarColor(theme)
  try {
    if (theme === DEFAULT_THEME) localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Private mode or storage off: the theme lasts for this page only.
  }
  for (const listener of listeners) listener()
}
