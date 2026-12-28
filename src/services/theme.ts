import { themePreferences, type ResolvedTheme, type ThemePreference } from '@/contracts/theme'

export function parseThemePreference(value: unknown): ThemePreference {
  return themePreferences.find((preference) => preference === value) ?? 'system'
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  return preference === 'system' ? (systemDark ? 'dark' : 'light') : preference
}
