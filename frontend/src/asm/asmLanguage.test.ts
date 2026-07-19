import { describe, expect, it } from 'vitest'

import type { IsaDefinition } from '../isa/isaModel'
import type { MachineModel } from '../machine/machineModel'
import { buildTokenSets, classifyWord } from './asmLanguage'

const isa: IsaDefinition = {
  description: '',
  opcodeField: { offset: 0, width: 8 },
  instructions: [
    {
      id: 'a',
      mnemonic: 'LDI',
      opcode: 1,
      words: 1,
      operands: [],
      flagsAffected: [],
      doc: '',
      microOps: [],
    },
  ],
}

const model: MachineModel = {
  modelVersion: 1,
  banks: [
    { name: 'R', width: 8, count: 2 },
    { name: 'ACC', width: 8, count: 1 },
  ],
  memories: [{ name: 'MAIN', size: 16, width: 8 }],
  flags: [],
  pc: { width: 8 },
  programMemory: 'MAIN',
}

describe('buildTokenSets', () => {
  it('collects lower-cased mnemonics, register names, and directives', () => {
    const sets = buildTokenSets(isa, model)
    expect(sets.mnemonics.has('ldi')).toBe(true)
    expect(sets.registers.has('r0')).toBe(true)
    expect(sets.registers.has('r1')).toBe(true)
    expect(sets.registers.has('acc')).toBe(true)
    expect(sets.registers.has('r2')).toBe(false)
    expect(sets.directives.has('.org')).toBe(true)
  })

  it('works without a model (no registers)', () => {
    const sets = buildTokenSets(isa, null)
    expect(sets.registers.size).toBe(0)
  })
})

describe('classifyWord', () => {
  const sets = buildTokenSets(isa, model)

  it('classifies labels, mnemonics, registers, and plain identifiers', () => {
    expect(classifyWord('start', true, sets)).toBe('labelName')
    expect(classifyWord('LDI', false, sets)).toBe('keyword')
    expect(classifyWord('ldi', false, sets)).toBe('keyword')
    expect(classifyWord('R1', false, sets)).toBe('typeName')
    expect(classifyWord('acc', false, sets)).toBe('typeName')
    expect(classifyWord('someLabelRef', false, sets)).toBe('variableName')
  })
})
