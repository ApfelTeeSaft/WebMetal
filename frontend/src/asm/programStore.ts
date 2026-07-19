import { create } from 'zustand'

import type { AssembleResult } from './assembler'

export interface Program {
  id: string
  name: string
  source: string
}

export const STARTER_SOURCE = `; Write assembly for your CPU here.
; Syntax: docs/assembly-syntax.md - labels, #immediates, .org/.word/.byte
`

export function defaultPrograms(): Program[] {
  return [{ id: crypto.randomUUID(), name: 'main', source: STARTER_SOURCE }]
}

export interface ProgramState {
  programs: Program[]
  /** Selected program (UI state, not persisted). */
  activeId: string | null
  /** Last assemble outcome shown in the Output tab (transient). */
  result: { programId: string; result: AssembleResult } | null
  setActive: (id: string) => void
  addProgram: () => void
  renameProgram: (id: string, name: string) => void
  updateSource: (id: string, source: string) => void
  removeProgram: (id: string) => void
  setResult: (programId: string, result: AssembleResult) => void
  loadPrograms: (programs: Program[]) => void
  resetPrograms: () => void
}

export const useProgramStore = create<ProgramState>()((set, get) => ({
  programs: defaultPrograms(),
  activeId: null,
  result: null,

  setActive: (id) => set({ activeId: id }),

  addProgram: () => {
    const { programs } = get()
    const names = new Set(programs.map((p) => p.name.toLowerCase()))
    let n = programs.length + 1
    let name = `program${n}`
    while (names.has(name.toLowerCase())) name = `program${++n}`
    const program: Program = {
      id: crypto.randomUUID(),
      name,
      source: STARTER_SOURCE,
    }
    set({ programs: [...programs, program], activeId: program.id })
  },

  renameProgram: (id, name) => {
    const trimmed = name.trim()
    if (trimmed.length === 0) return
    set({
      programs: get().programs.map((p) =>
        p.id === id ? { ...p, name: trimmed } : p,
      ),
    })
  },

  updateSource: (id, source) => {
    set({
      programs: get().programs.map((p) => (p.id === id ? { ...p, source } : p)),
    })
  },

  removeProgram: (id) => {
    const { programs, activeId, result } = get()
    const remaining = programs.filter((p) => p.id !== id)
    set({
      programs: remaining,
      activeId: activeId === id ? (remaining[0]?.id ?? null) : activeId,
      result: result?.programId === id ? null : result,
    })
  },

  setResult: (programId, result) => set({ result: { programId, result } }),

  loadPrograms: (programs) =>
    set({
      programs,
      activeId: programs[0]?.id ?? null,
      result: null,
    }),

  resetPrograms: () => {
    const programs = defaultPrograms()
    set({ programs, activeId: programs[0]?.id ?? null, result: null })
  },
}))

/** The active program, resolved (helper for components). */
export function activeProgramOf(state: ProgramState): Program | null {
  return (
    state.programs.find((p) => p.id === state.activeId) ??
    state.programs[0] ??
    null
  )
}
