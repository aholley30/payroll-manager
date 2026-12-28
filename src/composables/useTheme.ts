import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { ThemePreference } from '@/contracts/theme'
import { createThemeRepository } from '@/repositories/themeRepository'
import { parseThemePreference, resolveTheme } from '@/services/theme'

export function useTheme() {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const preference = ref<ThemePreference>('system')
  const systemDark = ref(media.matches)
  const persistenceError = ref(false)
  try {
    preference.value = parseThemePreference(createThemeRepository(window.localStorage).load())
  } catch {
    persistenceError.value = true
  }
  const resolved = computed(() => resolveTheme(preference.value, systemDark.value))
  const onSystemChange = (event: MediaQueryListEvent) => {
    systemDark.value = event.matches
  }

  watch(resolved, (theme) => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, { immediate: true })

  function setPreference(next: ThemePreference) {
    preference.value = next
    try {
      createThemeRepository(window.localStorage).save(next)
      persistenceError.value = false
    } catch {
      persistenceError.value = true
    }
  }

  onMounted(() => media.addEventListener('change', onSystemChange))
  onUnmounted(() => media.removeEventListener('change', onSystemChange))
  return { preference, setPreference, persistenceError }
}
