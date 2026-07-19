import { create } from 'zustand'

import { checkpoint } from '../model/history'
import type { MicroOp } from '../machine/microOps'
import {
  defaultIsa,
  newInstruction,
  type Instruction,
  type IsaDefinition,
  type OperandSlot,
} from './isaModel'

export interface IsaState {
  isa: IsaDefinition
  /** Currently selected instruction (UI state, not persisted). */
  selectedId: string | null
  select: (id: string | null) => void
  setIsaMeta: (
    patch: Partial<Pick<IsaDefinition, 'description' | 'opcodeField'>>,
  ) => void
  addInstruction: () => void
  updateInstruction: (
    id: string,
    patch: Partial<Omit<Instruction, 'id'>>,
  ) => void
  removeInstruction: (id: string) => void
  addOperand: (instructionId: string) => void
  updateOperand: (
    instructionId: string,
    index: number,
    patch: Partial<OperandSlot>,
  ) => void
  removeOperand: (instructionId: string, index: number) => void
  addMicroOp: (instructionId: string, op: MicroOp) => void
  updateMicroOp: (instructionId: string, index: number, op: MicroOp) => void
  removeMicroOp: (instructionId: string, index: number) => void
  moveMicroOp: (instructionId: string, index: number, delta: -1 | 1) => void
  /** Replace the whole ISA (project load). */
  loadIsa: (isa: IsaDefinition) => void
  resetIsa: () => void
}

function patchInstruction(
  isa: IsaDefinition,
  id: string,
  update: (instr: Instruction) => Instruction,
): IsaDefinition {
  return {
    ...isa,
    instructions: isa.instructions.map((instr) =>
      instr.id === id ? update(instr) : instr,
    ),
  }
}

export const useIsaStore = create<IsaState>()((set, get) => ({
  isa: defaultIsa(),
  selectedId: null,

  select: (id) => set({ selectedId: id }),

  setIsaMeta: (patch) => {
    checkpoint('isa:meta')
    set({ isa: { ...get().isa, ...patch } })
  },

  addInstruction: () => {
    checkpoint()
    const isa = get().isa
    const instr = newInstruction(isa.instructions)
    set({
      isa: { ...isa, instructions: [...isa.instructions, instr] },
      selectedId: instr.id,
    })
  },

  updateInstruction: (id, patch) => {
    checkpoint(`isa:instr:${id}`)
    set({
      isa: patchInstruction(get().isa, id, (instr) => ({
        ...instr,
        ...patch,
        id: instr.id,
      })),
    })
  },

  removeInstruction: (id) => {
    checkpoint()
    const isa = get().isa
    set({
      isa: {
        ...isa,
        instructions: isa.instructions.filter((i) => i.id !== id),
      },
      selectedId: get().selectedId === id ? null : get().selectedId,
    })
  },

  addOperand: (instructionId) => {
    checkpoint()
    set({
      isa: patchInstruction(get().isa, instructionId, (instr) => {
        const names = new Set(instr.operands.map((o) => o.name))
        let n = instr.operands.length
        let name = `op${n}`
        while (names.has(name)) name = `op${++n}`
        const operand: OperandSlot = {
          name,
          kind: 'immediate',
          field: { word: Math.min(1, instr.words - 1), offset: 0, width: 8 },
        }
        return { ...instr, operands: [...instr.operands, operand] }
      }),
    })
  },

  updateOperand: (instructionId, index, patch) => {
    checkpoint(`isa:operand:${instructionId}:${index}`)
    set({
      isa: patchInstruction(get().isa, instructionId, (instr) => ({
        ...instr,
        operands: instr.operands.map((operand, i) =>
          i === index ? { ...operand, ...patch } : operand,
        ),
      })),
    })
  },

  removeOperand: (instructionId, index) => {
    checkpoint()
    set({
      isa: patchInstruction(get().isa, instructionId, (instr) => ({
        ...instr,
        operands: instr.operands.filter((_, i) => i !== index),
      })),
    })
  },

  addMicroOp: (instructionId, op) => {
    checkpoint()
    set({
      isa: patchInstruction(get().isa, instructionId, (instr) => ({
        ...instr,
        microOps: [...instr.microOps, op],
      })),
    })
  },

  updateMicroOp: (instructionId, index, op) => {
    checkpoint(`isa:microop:${instructionId}:${index}`)
    set({
      isa: patchInstruction(get().isa, instructionId, (instr) => ({
        ...instr,
        microOps: instr.microOps.map((existing, i) =>
          i === index ? op : existing,
        ),
      })),
    })
  },

  removeMicroOp: (instructionId, index) => {
    checkpoint()
    set({
      isa: patchInstruction(get().isa, instructionId, (instr) => ({
        ...instr,
        microOps: instr.microOps.filter((_, i) => i !== index),
      })),
    })
  },

  moveMicroOp: (instructionId, index, delta) => {
    checkpoint()
    set({
      isa: patchInstruction(get().isa, instructionId, (instr) => {
        const target = index + delta
        if (target < 0 || target >= instr.microOps.length) return instr
        const microOps = [...instr.microOps]
        const [moved] = microOps.splice(index, 1)
        if (moved) microOps.splice(target, 0, moved)
        return { ...instr, microOps }
      }),
    })
  },

  loadIsa: (isa) => set({ isa, selectedId: null }),
  resetIsa: () => set({ isa: defaultIsa(), selectedId: null }),
}))
