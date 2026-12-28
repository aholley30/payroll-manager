import { describe, expect, it } from 'vitest'
import { parseThemePreference, resolveTheme } from './theme'

describe('theme preference', () => {
  it('uses system when no valid preference is available', () => {
    expect(parseThemePreference(null)).toBe('system')
    expect(parseThemePreference('unknown')).toBe('system')
  })
  it('preserves supported preferences', () => {
    expect(parseThemePreference('light')).toBe('light')
    expect(parseThemePreference('dark')).toBe('dark')
  })
  it('follows the system when requested', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
  it('respects a manual choice regardless of system', () => {
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })
})
