/**
 * Light/dark theme handling.
 *
 * The active theme lives as `data-theme` on <html>. An inline script in
 * index.html applies it before first paint (no flash); this module owns it
 * afterwards. The user's explicit choice persists in localStorage.
 */

export type Theme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'webmetal.theme'

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

export function nextTheme(theme: Theme): Theme {
  return theme === 'light' ? 'dark' : 'light'
}

/** Pure resolution rule: explicit stored choice wins, else the OS preference. */
export function resolveInitialTheme(
  stored: string | null,
  prefersDark: boolean,
): Theme {
  if (isTheme(stored)) return stored
  return prefersDark ? 'dark' : 'light'
}

/** Read the initial theme in a browser; safe to call in non-DOM tests. */
export function readInitialTheme(): Theme {
  if (typeof document === 'undefined') return 'light'
  // The index.html inline script already resolved storage + OS preference.
  const applied = document.documentElement.dataset['theme']
  if (isTheme(applied)) return applied
  let stored: string | null = null
  try {
    stored = window.localStorage.getItem(THEME_STORAGE_KEY)
  } catch {
    // Storage can be unavailable (e.g. blocked); fall through to OS preference.
  }
  return resolveInitialTheme(
    stored,
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
}

/** Apply the theme to the document and persist the choice. */
export function applyTheme(theme: Theme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset['theme'] = theme
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Persisting is best-effort.
  }
}
