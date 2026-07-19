import { describe, expect, it } from 'vitest'

import { APP_NAME, appTitle } from './meta'

describe('appTitle', () => {
  it('combines the app name and version', () => {
    expect(appTitle('0.1.0')).toBe('WebMetal v0.1.0')
  })

  it('starts with the app name', () => {
    expect(appTitle('1.2.3').startsWith(APP_NAME)).toBe(true)
  })
})
