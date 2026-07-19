import { beforeEach, describe, expect, it } from 'vitest'

import { defaultIsa } from './isaModel'
import { useIsaStore } from './isaStore'

beforeEach(() => {
  useIsaStore.setState({ isa: defaultIsa(), selectedId: null })
})

const state = () => useIsaStore.getState()

describe('instruction management', () => {
  it('adds instructions with unique mnemonics and opcodes, selecting them', () => {
    state().addInstruction()
    state().addInstruction()
    const [a, b] = state().isa.instructions
    expect(a?.mnemonic).not.toBe(b?.mnemonic)
    expect(a?.opcode).not.toBe(b?.opcode)
    expect(state().selectedId).toBe(b?.id)
  })

  it('updates without clobbering the id', () => {
    state().addInstruction()
    const id = state().isa.instructions[0]?.id ?? ''
    state().updateInstruction(id, { mnemonic: 'LDA', opcode: 7 })
    const instr = state().isa.instructions[0]
    expect(instr?.id).toBe(id)
    expect(instr?.mnemonic).toBe('LDA')
    expect(instr?.opcode).toBe(7)
  })

  it('removes instructions and clears their selection', () => {
    state().addInstruction()
    const id = state().isa.instructions[0]?.id ?? ''
    state().removeInstruction(id)
    expect(state().isa.instructions).toHaveLength(0)
    expect(state().selectedId).toBeNull()
  })
})

describe('operand management', () => {
  it('adds operands with unique default names', () => {
    state().addInstruction()
    const id = state().isa.instructions[0]?.id ?? ''
    state().addOperand(id)
    state().addOperand(id)
    const names = state().isa.instructions[0]?.operands.map((o) => o.name)
    expect(new Set(names).size).toBe(2)
  })

  it('updates and removes operands by index', () => {
    state().addInstruction()
    const id = state().isa.instructions[0]?.id ?? ''
    state().addOperand(id)
    state().updateOperand(id, 0, { name: 'imm', kind: 'immediate' })
    expect(state().isa.instructions[0]?.operands[0]?.name).toBe('imm')
    state().removeOperand(id, 0)
    expect(state().isa.instructions[0]?.operands).toHaveLength(0)
  })
})

describe('micro-op management', () => {
  it('adds, reorders, and removes micro-ops', () => {
    state().addInstruction()
    const id = state().isa.instructions[0]?.id ?? ''
    state().addMicroOp(id, { op: 'halt' })
    state().addMicroOp(id, { op: 'jump', target: { kind: 'const', value: 0 } })
    expect(state().isa.instructions[0]?.microOps.map((o) => o.op)).toEqual([
      'halt',
      'jump',
    ])

    state().moveMicroOp(id, 1, -1)
    expect(state().isa.instructions[0]?.microOps.map((o) => o.op)).toEqual([
      'jump',
      'halt',
    ])

    // Out-of-range moves are no-ops
    state().moveMicroOp(id, 0, -1)
    expect(state().isa.instructions[0]?.microOps.map((o) => o.op)).toEqual([
      'jump',
      'halt',
    ])

    state().removeMicroOp(id, 0)
    expect(state().isa.instructions[0]?.microOps.map((o) => o.op)).toEqual([
      'halt',
    ])
  })
})
