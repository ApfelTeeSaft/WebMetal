import { describe, expect, it } from 'vitest'

import { isTheme, nextTheme, resolveInitialTheme } from './theme'

describe('isTheme', () => {
  it('accepts the two valid themes', () => {
    expect(isTheme('light')).toBe(true)
    expect(isTheme('dark')).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isTheme('blue')).toBe(false)
    expect(isTheme(null)).toBe(false)
    expect(isTheme(undefined)).toBe(false)
  })
})

describe('nextTheme', () => {
  it('toggles between light and dark', () => {
    expect(nextTheme('light')).toBe('dark')
    expect(nextTheme('dark')).toBe('light')
  })
})

describe('resolveInitialTheme', () => {
  it('prefers a valid stored choice over the OS preference', () => {
    expect(resolveInitialTheme('light', true)).toBe('light')
    expect(resolveInitialTheme('dark', false)).toBe('dark')
  })

  it('falls back to the OS preference for missing or invalid values', () => {
    expect(resolveInitialTheme(null, true)).toBe('dark')
    expect(resolveInitialTheme(null, false)).toBe('light')
    expect(resolveInitialTheme('garbage', true)).toBe('dark')
  })
})
