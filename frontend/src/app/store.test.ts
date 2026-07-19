import { beforeEach, describe, expect, it } from 'vitest'

import { clampPanelSize, PANEL_LIMITS, useAppStore } from './store'

const initial = useAppStore.getState()

beforeEach(() => {
  useAppStore.setState(initial, true)
})

describe('theme actions', () => {
  it('toggleTheme flips the theme', () => {
    const before = useAppStore.getState().theme
    useAppStore.getState().toggleTheme()
    expect(useAppStore.getState().theme).not.toBe(before)
    useAppStore.getState().toggleTheme()
    expect(useAppStore.getState().theme).toBe(before)
  })

  it('setTheme sets an explicit theme', () => {
    useAppStore.getState().setTheme('dark')
    expect(useAppStore.getState().theme).toBe('dark')
  })
})

describe('panel actions', () => {
  it('togglePanel flips only the given side', () => {
    useAppStore.getState().togglePanel('toolbox')
    const { panelOpen } = useAppStore.getState()
    expect(panelOpen.toolbox).toBe(false)
    expect(panelOpen.inspector).toBe(true)
    expect(panelOpen.bottom).toBe(true)
  })

  it('setPanelSize clamps to the panel limits', () => {
    useAppStore.getState().setPanelSize('toolbox', 10_000)
    expect(useAppStore.getState().panelSize.toolbox).toBe(
      PANEL_LIMITS.toolbox.max,
    )
    useAppStore.getState().setPanelSize('toolbox', 1)
    expect(useAppStore.getState().panelSize.toolbox).toBe(
      PANEL_LIMITS.toolbox.min,
    )
  })
})

describe('clampPanelSize', () => {
  it('passes through in-range values (rounded)', () => {
    expect(clampPanelSize('bottom', 200.4)).toBe(200)
  })
})
