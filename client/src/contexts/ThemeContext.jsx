import { createContext, useCallback, useContext, useEffect, useState } from 'react'

export const THEME_STORAGE_KEY = 'tafera-theme'

const getSystemTheme = () => {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark'
  }
  return 'light'
}

export function resolveInitialThemeMode() {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(THEME_STORAGE_KEY)
      if (stored === 'dark' || stored === 'light' || stored === 'system') {
        return stored
      }
    }
  } catch {
    // Ignore storage restrictions.
  }

  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme')
    if (attr === 'dark' || attr === 'light') return attr
  }

  return 'light'
}

export function resolveInitialTheme() {
  const mode = resolveInitialThemeMode()
  if (mode === 'system') return getSystemTheme()
  return mode
}

export function applyTheme(themeOrMode) {
  const mode =
    themeOrMode === 'dark' || themeOrMode === 'light' || themeOrMode === 'system'
      ? themeOrMode
      : 'light'
  const effectiveTheme = mode === 'system' ? getSystemTheme() : mode

  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', effectiveTheme)
    document.documentElement.style.colorScheme = effectiveTheme
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, mode)
    }
  } catch {
    // Ignore storage restrictions.
  }
  return effectiveTheme
}

export const ThemeContext = createContext(null)

export function ThemeProvider({ children }) {
  const [themeMode, setThemeModeState] = useState(resolveInitialThemeMode)
  const [theme, setThemeState] = useState(() =>
    themeMode === 'system' ? getSystemTheme() : themeMode,
  )

  useEffect(() => {
    const effective = themeMode === 'system' ? getSystemTheme() : themeMode
    setThemeState(effective)
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', effective)
      document.documentElement.style.colorScheme = effective
    }

    if (
      themeMode !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return undefined
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event) => {
      const next = event.matches ? 'dark' : 'light'
      setThemeState(next)
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', next)
        document.documentElement.style.colorScheme = next
      }
    }
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', handleChange)
      return () => media.removeEventListener('change', handleChange)
    }
    return undefined
  }, [themeMode])

  const setTheme = useCallback((nextTheme) => {
    const mode =
      nextTheme === 'dark' || nextTheme === 'light' || nextTheme === 'system'
        ? nextTheme
        : 'light'
    const effective = applyTheme(mode)
    setThemeModeState(mode)
    setThemeState(effective)
  }, [])

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next = current === 'dark' ? 'light' : 'dark'
      applyTheme(next)
      setThemeModeState(next)
      return next
    })
  }, [])

  return (
    <ThemeContext.Provider
      value={{
        theme,
        themeMode,
        isDark: theme === 'dark',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  const [fallbackMode, setFallbackMode] = useState(resolveInitialThemeMode)
  const fallbackTheme = fallbackMode === 'system' ? getSystemTheme() : fallbackMode

  const fallbackToggle = useCallback(() => {
    setFallbackMode((current) => {
      const effective = current === 'system' ? getSystemTheme() : current
      const next = effective === 'dark' ? 'light' : 'dark'
      applyTheme(next)
      return next
    })
  }, [])

  if (context) return context

  return {
    theme: fallbackTheme,
    themeMode: fallbackMode,
    isDark: fallbackTheme === 'dark',
    setTheme: (nextTheme) => {
      const mode =
        nextTheme === 'dark' || nextTheme === 'light' || nextTheme === 'system'
          ? nextTheme
          : 'light'
      applyTheme(mode)
      setFallbackMode(mode)
    },
    toggleTheme: fallbackToggle,
  }
}
