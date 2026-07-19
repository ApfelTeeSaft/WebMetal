import { describe, expect, it } from 'vitest'

import type { MachineModel } from '../machine/machineModel'
import type { Instruction, IsaDefinition } from './isaModel'
import { validateIsa } from './validateIsa'

const model: MachineModel = {
  modelVersion: 1,
  banks: [{ name: 'R', width: 8, count: 4 }],
  memories: [{ name: 'MAIN', size: 256, width: 8 }],
  flags: ['Z', 'N', 'C'],
  pc: { width: 16 },
  programMemory: 'MAIN',
}

let n = 0
function instr(patch: Partial<Instruction>): Instruction {
  return {
    id: `i${++n}`,
    mnemonic: `OP${n}`,
    opcode: n,
    words: 2,
    operands: [],
    flagsAffected: [],
    doc: '',
    microOps: [{ op: 'halt' }],
    ...patch,
  }
}

function isa(instructions: Instruction[]): IsaDefinition {
  return { description: '', opcodeField: { offset: 0, width: 8 }, instructions }
}

const errors = (d: { severity: string; message: string }[]) =>
  d.filter((x) => x.severity === 'error').map((x) => x.message)
const warnings = (d: { severity: string; message: string }[]) =>
  d.filter((x) => x.severity === 'warning').map((x) => x.message)

describe('validateIsa', () => {
  it('accepts a sound instruction', () => {
    const good = instr({
      mnemonic: 'LDI',
      operands: [
        {
          name: 'rd',
          kind: 'register',
          bank: 'R',
          field: { word: 1, offset: 6, width: 2 },
        },
        {
          name: 'imm',
          kind: 'immediate',
          field: { word: 1, offset: 0, width: 6 },
        },
      ],
      microOps: [
        {
          op: 'move',
          dst: {
            kind: 'reg',
            bank: 'R',
            index: { kind: 'operand', field: 'rd' },
          },
          src: { kind: 'operand', field: 'imm' },
        },
      ],
    })
    expect(errors(validateIsa(isa([good]), model))).toEqual([])
  })

  it('flags duplicate mnemonics and opcode collisions', () => {
    const a = instr({ mnemonic: 'NOP', opcode: 1 })
    const b = instr({ mnemonic: 'nop', opcode: 1 })
    const found = errors(validateIsa(isa([a, b]), model)).join()
    expect(found).toContain('duplicate mnemonic')
    expect(found).toContain('collides')
  })

  it('flags opcodes that do not fit the opcode field', () => {
    const bad = instr({ opcode: 300 })
    expect(errors(validateIsa(isa([bad]), model)).join()).toContain(
      'does not fit',
    )
  })

  it('flags operand fields that overlap the opcode or each other', () => {
    const bad = instr({
      operands: [
        {
          name: 'a',
          kind: 'immediate',
          field: { word: 0, offset: 4, width: 8 }, // overlaps opcode bits 0-7
        },
        {
          name: 'b',
          kind: 'immediate',
          field: { word: 0, offset: 6, width: 4 }, // overlaps a
        },
      ],
    })
    const found = errors(validateIsa(isa([bad]), model)).join()
    expect(found).toContain('overlaps the opcode field')
    expect(found).toContain('overlaps operand "a"')
  })

  it('flags operand fields outside the instruction or the word', () => {
    const bad = instr({
      words: 1,
      operands: [
        {
          name: 'x',
          kind: 'immediate',
          field: { word: 1, offset: 0, width: 8 },
        },
        {
          name: 'y',
          kind: 'immediate',
          field: { word: 0, offset: 6, width: 8 }, // 6+8 > 8-bit word
        },
      ],
    })
    const found = errors(validateIsa(isa([bad]), model)).join()
    expect(found).toContain('word 1, but the instruction is only 1')
    expect(found).toContain('does not fit a 8-bit word')
  })

  it('flags register operands with missing or unknown banks', () => {
    const noBank = instr({
      operands: [
        {
          name: 'rd',
          kind: 'register',
          field: { word: 1, offset: 0, width: 2 },
        },
      ],
    })
    const ghost = instr({
      operands: [
        {
          name: 'rs',
          kind: 'register',
          bank: 'GHOST',
          field: { word: 1, offset: 0, width: 2 },
        },
      ],
    })
    expect(errors(validateIsa(isa([noBank]), model)).join()).toContain(
      'no bank selected',
    )
    expect(errors(validateIsa(isa([ghost]), model)).join()).toContain(
      'unknown bank',
    )
  })

  it('warns when a register field cannot address the whole bank', () => {
    const narrow = instr({
      operands: [
        {
          name: 'rd',
          kind: 'register',
          bank: 'R',
          field: { word: 1, offset: 0, width: 1 }, // 2 of 4 registers
        },
      ],
    })
    expect(warnings(validateIsa(isa([narrow]), model)).join()).toContain(
      'not all are addressable',
    )
  })

  it('flags micro-ops referencing unknown operands and components', () => {
    const bad = instr({
      microOps: [
        {
          op: 'move',
          dst: {
            kind: 'reg',
            bank: 'GHOST',
            index: { kind: 'operand', field: 'nope' },
          },
          src: { kind: 'flag', name: 'X' },
        },
        {
          op: 'load',
          memory: 'VOID',
          dst: { kind: 'temp', index: 0 },
          addr: { kind: 'const', value: 0 },
        },
      ],
    })
    const found = errors(validateIsa(isa([bad]), model)).join()
    expect(found).toContain('references operand "nope"')
    expect(found).toContain('unknown register bank "GHOST"')
    expect(found).toContain('unknown flag "X"')
    expect(found).toContain('unknown memory "VOID"')
  })

  it('warns about no-op instructions and unknown flagsAffected', () => {
    const empty = instr({ microOps: [], flagsAffected: ['Q'] })
    const found = warnings(validateIsa(isa([empty]), model)).join()
    expect(found).toContain('no micro-ops')
    expect(found).toContain('lists "Q"')
  })

  it('skips model-dependent checks without a model', () => {
    const needsModel = instr({
      operands: [
        {
          name: 'rd',
          kind: 'register',
          bank: 'R',
          field: { word: 1, offset: 0, width: 2 },
        },
      ],
    })
    expect(errors(validateIsa(isa([needsModel]), null))).toEqual([])
  })
})
