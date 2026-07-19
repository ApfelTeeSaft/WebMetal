import { beforeEach, describe, expect, it } from 'vitest'

import {
  activeProgramOf,
  defaultPrograms,
  useProgramStore,
} from './programStore'

beforeEach(() => {
  useProgramStore.getState().resetPrograms()
})

const state = () => useProgramStore.getState()

describe('program management', () => {
  it('starts with a default "main" program, active', () => {
    expect(state().programs).toHaveLength(1)
    expect(state().programs[0]?.name).toBe('main')
    expect(activeProgramOf(state())?.name).toBe('main')
  })

  it('adds programs with unique names and selects them', () => {
    state().addProgram()
    state().addProgram()
    const names = state().programs.map((p) => p.name)
    expect(new Set(names).size).toBe(3)
    expect(activeProgramOf(state())?.name).toBe(names[2])
  })

  it('renames (trimmed, non-empty only)', () => {
    const id = state().programs[0]?.id ?? ''
    state().renameProgram(id, '  boot  ')
    expect(state().programs[0]?.name).toBe('boot')
    state().renameProgram(id, '   ')
    expect(state().programs[0]?.name).toBe('boot')
  })

  it('updates source per program', () => {
    state().addProgram()
    const [a, b] = state().programs
    if (!a || !b) throw new Error('setup')
    state().updateSource(a.id, 'HLT')
    expect(state().programs[0]?.source).toBe('HLT')
    expect(state().programs[1]?.source).toBe(b.source)
  })

  it('removing the active program falls back to the first remaining', () => {
    state().addProgram()
    const second = state().programs[1]
    if (!second) throw new Error('setup')
    expect(state().activeId).toBe(second.id)
    state().removeProgram(second.id)
    expect(activeProgramOf(state())?.name).toBe('main')
  })

  it('loadPrograms replaces everything and clears results', () => {
    state().setResult(state().programs[0]?.id ?? '', {
      ok: true,
      diagnostics: [],
      segments: [],
      sourceMap: [],
      labels: {},
    })
    const programs = defaultPrograms()
    state().loadPrograms(programs)
    expect(state().programs).toBe(programs)
    expect(state().result).toBeNull()
    expect(state().activeId).toBe(programs[0]?.id)
  })

  it('handles an empty program list (imported doc with no programs)', () => {
    state().loadPrograms([])
    expect(activeProgramOf(state())).toBeNull()
  })
})
