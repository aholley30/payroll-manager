import { ref, watch } from 'vue'
import type { ThemePreference } from '@/contracts/theme'
import { createThemeRepository } from '@/repositories/themeRepository'
import { resolveTheme, toggleTheme } from '@/services/theme'

export function useTheme() {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const preference = ref<ThemePreference>(resolveTheme(null, systemDark))
  const persistenceError = ref(false)
  try {
    preference.value = resolveTheme(createThemeRepository(window.localStorage).load(), systemDark)
  } catch {
    persistenceError.value = true
  }

  watch(preference, (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, { immediate: true })

  function toggle() {
    preference.value = toggleTheme(preference.value)
    try {
      createThemeRepository(window.localStorage).save(preference.value)
      persistenceError.value = false
    } catch {
      persistenceError.value = true
    }
  }

  return { preference, toggle, persistenceError }
}
