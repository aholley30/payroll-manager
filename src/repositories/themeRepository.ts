import type { ThemePreference } from '@/contracts/theme'

const key = 'payroll-manager:theme'

export interface ThemeRepository {
  load(): string | null
  save(preference: ThemePreference): void
}

// Only a non-sensitive appearance preference is stored here, never payroll data.
export function createThemeRepository(storage: Storage): ThemeRepository {
  return {
    load: () => storage.getItem(key),
    save: (preference) => storage.setItem(key, preference),
  }
}
