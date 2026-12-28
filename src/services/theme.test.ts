import { describe, expect, it } from 'vitest'
import { resolveTheme, toggleTheme } from '@/services/theme'

describe('theme preference', () => {
  it('defaults to the current system theme when no preference is saved', () => {
    expect(resolveTheme(null, true)).toBe('dark')
    expect(resolveTheme(null, false)).toBe('light')
  })
  it('handles invalid or legacy system preferences using the system default', () => {
    expect(resolveTheme('unknown', false)).toBe('light')
    expect(resolveTheme('system', true)).toBe('dark')
  })
  it('respects a manual choice regardless of system', () => {
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })
  it('toggles between light and dark', () => {
    expect(toggleTheme('light')).toBe('dark')
    expect(toggleTheme('dark')).toBe('light')
  })
})
