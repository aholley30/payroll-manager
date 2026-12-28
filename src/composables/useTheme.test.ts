import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { useTheme } from '@/composables/useTheme'

let scope: EffectScope | undefined

function setup(saved: string | null, systemDark: boolean) {
  const media = new EventTarget()
  const removeListener = vi.spyOn(media, 'removeEventListener')
  const setItem = vi.fn()
  const setDarkClass = vi.fn()
  vi.stubGlobal('window', {
    matchMedia: () => Object.assign(media, { matches: systemDark }),
    localStorage: { getItem: () => saved, setItem },
  })
  vi.stubGlobal('document', {
    documentElement: { classList: { toggle: setDarkClass } },
  })

  scope = effectScope()
  const theme = scope.run(useTheme)!
  async function changeSystem(dark: boolean) {
    media.dispatchEvent(Object.assign(new Event('change'), { matches: dark }))
    await nextTick()
  }

  return { ...theme, changeSystem, setItem, setDarkClass, removeListener }
}

afterEach(() => {
  scope?.stop()
  vi.unstubAllGlobals()
})

describe('appearance toggle', () => {
  it.each([null, 'system'])('follows system changes with stored preference %s until toggled', async saved => {
    const theme = setup(saved, false)
    expect(theme.preference.value).toBe('light')
    await theme.changeSystem(true)
    expect(theme.preference.value).toBe('dark')
    expect(theme.setDarkClass).toHaveBeenLastCalledWith('dark', true)
    expect(theme.setItem).not.toHaveBeenCalled()

    theme.toggle()
    await nextTick()
    expect(theme.preference.value).toBe('light')
    expect(theme.setItem).toHaveBeenLastCalledWith('payroll-manager:theme', 'light')
    await theme.changeSystem(false)
    await theme.changeSystem(true)
    expect(theme.preference.value).toBe('light')
    expect(theme.setDarkClass).toHaveBeenLastCalledWith('dark', false)
  })

  it('respects an existing manual choice across system changes', async () => {
    const theme = setup('dark', false)
    expect(theme.preference.value).toBe('dark')
    await theme.changeSystem(true)
    await theme.changeSystem(false)
    expect(theme.preference.value).toBe('dark')
    expect(theme.setItem).not.toHaveBeenCalled()
  })

  it('removes the system listener when the composable scope is disposed', () => {
    const theme = setup(null, false)
    scope?.stop()
    expect(theme.removeListener).toHaveBeenCalledWith('change', expect.any(Function))
  })
})
