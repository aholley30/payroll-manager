import { computed, onScopeDispose, ref, watch } from 'vue'
import type { ThemePreference } from '@/contracts/theme'
import { createThemeRepository } from '@/repositories/themeRepository'
import { resolveTheme, toggleTheme } from '@/services/theme'

export function useTheme() {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const systemDark = ref(media.matches)
  const manualPreference = ref<ThemePreference | null>(null)
  const persistenceError = ref(false)
  try {
    const saved = createThemeRepository(window.localStorage).load()
    if (saved === 'light' || saved === 'dark') manualPreference.value = saved
  } catch {
    persistenceError.value = true
  }

  const preference = computed(() => resolveTheme(manualPreference.value, systemDark.value))
  const onSystemChange = (event: MediaQueryListEvent) => {
    systemDark.value = event.matches
  }
  media.addEventListener('change', onSystemChange)
  onScopeDispose(() => media.removeEventListener('change', onSystemChange))

  watch(preference, (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, { immediate: true })

  function toggle() {
    const next = toggleTheme(preference.value)
    manualPreference.value = next
    try {
      createThemeRepository(window.localStorage).save(next)
      persistenceError.value = false
    } catch {
      persistenceError.value = true
    }
  }

  return { preference, toggle, persistenceError }
}
