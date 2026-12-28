import type { ThemePreference } from '@/contracts/theme'

export function resolveTheme(saved: unknown, systemDark: boolean): ThemePreference {
  if (saved === 'light' || saved === 'dark') return saved
  return systemDark ? 'dark' : 'light'
}

export function toggleTheme(theme: ThemePreference): ThemePreference {
  return theme === 'light' ? 'dark' : 'light'
}
