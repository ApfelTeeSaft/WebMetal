import { describe, expect, it } from 'vitest'

import type { Instruction, IsaDefinition } from '../isa/isaModel'
import type { MachineModel } from '../machine/machineModel'
import { assemble } from './assembler'

/**
 * Test ISA (8-bit words, opcode = full word 0):
 *   LDI rd, #imm   [op=1] [rd:w1 b6-7 | imm:w1 b0-5]   2 words
 *   ADD rd, rs     [op=2] [rd:w1 b6-7 | rs:w1 b4-5]    2 words
 *   JMP addr       [op=3] [addr:w1 b0-7]               2 words
 *   HLT            [op=4]                              1 word
 */
let n = 0
function instr(patch: Partial<Instruction>): Instruction {
  return {
    id: `i${++n}`,
    mnemonic: 'X',
    opcode: 0,
    words: 1,
    operands: [],
    flagsAffected: [],
    doc: '',
    microOps: [],
    ...patch,
  }
}

const isa: IsaDefinition = {
  description: 'test',
  opcodeField: { offset: 0, width: 8 },
  instructions: [
    instr({
      mnemonic: 'LDI',
      opcode: 1,
      words: 2,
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
    }),
    instr({
      mnemonic: 'ADD',
      opcode: 2,
      words: 2,
      operands: [
        {
          name: 'rd',
          kind: 'register',
          bank: 'R',
          field: { word: 1, offset: 6, width: 2 },
        },
        {
          name: 'rs',
          kind: 'register',
          bank: 'R',
          field: { word: 1, offset: 4, width: 2 },
        },
      ],
    }),
    instr({
      mnemonic: 'JMP',
      opcode: 3,
      words: 2,
      operands: [
        {
          name: 'addr',
          kind: 'address',
          field: { word: 1, offset: 0, width: 8 },
        },
      ],
    }),
    instr({ mnemonic: 'HLT', opcode: 4, words: 1 }),
  ],
}

const model: MachineModel = {
  modelVersion: 1,
  banks: [
    { name: 'R', width: 8, count: 4 },
    { name: 'ACC', width: 8, count: 1 },
  ],
  memories: [{ name: 'MAIN', size: 256, width: 8 }],
  flags: ['Z', 'N', 'C'],
  pc: { width: 16 },
  programMemory: 'MAIN',
}

const errorsOf = (source: string) =>
  assemble(source, isa, model)
    .diagnostics.filter((d) => d.severity === 'error')
    .map((d) => `${d.line}:${d.column} ${d.message}`)

describe('assemble: happy path', () => {
  it('assembles a program with labels, data, and .org', () => {
    const source = [
      '; sum demo',
      'start:',
      '  LDI R0, #5      ; rd=0 imm=5',
      '  ADD R0, R1',
      'loop:  JMP loop',
      '  HLT',
      '  .org 0x10',
      'value: .word 42, 0xFF',
      '  .byte 1, 2',
      '  LDI R1, #value  ; label as immediate',
    ].join('\n')

    const result = assemble(source, isa, model)
    expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([])
    expect(result.ok).toBe(true)

    expect(result.segments).toEqual([
      {
        address: 0,
        values: [
          1,
          5, // LDI R0,#5 -> op, rd=0<<6|5
          2,
          0b0001_0000, // ADD R0,R1 -> rd=0,rs=1 -> bits 4-5 = 1
          3,
          4, // JMP loop (loop = 4)
          4, // HLT
        ],
      },
      {
        address: 0x10,
        values: [42, 0xff, 1, 2, 1, (1 << 6) | 0x10], // data + LDI R1,#0x10
      },
    ])

    expect(result.labels).toEqual({ start: 0, loop: 4, value: 0x10 })
    expect(result.sourceMap).toEqual([
      { address: 0, line: 3, words: 2 },
      { address: 2, line: 4, words: 2 },
      { address: 4, line: 5, words: 2 },
      { address: 6, line: 6, words: 1 },
      { address: 0x10, line: 8, words: 2 },
      { address: 0x12, line: 9, words: 2 },
      { address: 0x14, line: 10, words: 2 },
    ])
  })

  it('is case-insensitive for mnemonics, registers, and labels', () => {
    const result = assemble('Start: ldi r2, #1\n jmp START', isa, model)
    expect(result.ok).toBe(true)
    expect(result.segments[0]?.values).toEqual([1, (2 << 6) | 1, 3, 0])
  })

  it('accepts hex, binary, and $ literals', () => {
    const result = assemble('LDI R0, #0x0A\nJMP $10\n.word 0b111', isa, model)
    expect(result.ok).toBe(true)
    expect(result.segments[0]?.values).toEqual([1, 10, 3, 16, 7])
  })

  it('assembles an empty/comment-only source to nothing', () => {
    const result = assemble('; nothing here\n\n', isa, model)
    expect(result.ok).toBe(true)
    expect(result.segments).toEqual([])
  })
})

describe('assemble: errors', () => {
  it('rejects unknown mnemonics with a helpful list', () => {
    const [message] = errorsOf('  FOO R0')
    expect(message).toContain('unknown instruction "FOO"')
    expect(message).toContain('LDI')
  })

  it('rejects wrong operand counts', () => {
    expect(errorsOf('LDI R0').join()).toContain('expects 2 operand(s), got 1')
    expect(errorsOf('HLT 5').join()).toContain('expects 0 operand(s), got 1')
  })

  it('enforces immediate (#) and address (no #) syntax', () => {
    expect(errorsOf('LDI R0, 5').join()).toContain('write it as #5')
    expect(errorsOf('JMP #3').join()).toContain("without '#'")
  })

  it('rejects bad registers with the expected range', () => {
    expect(errorsOf('LDI R9, #1').join()).toContain(
      'expected a "R" register (R0…R3), got "R9"',
    )
    expect(errorsOf('LDI ACC, #1').join()).toContain('got "ACC"')
  })

  it('range-checks immediates against the field width', () => {
    expect(errorsOf('LDI R0, #64').join()).toContain(
      'value 64 does not fit operand "imm" (6 bits, max 63)',
    )
  })

  it('rejects duplicate and undefined labels', () => {
    expect(errorsOf('a:\na: HLT').join()).toContain('duplicate label "a"')
    expect(errorsOf('JMP nowhere').join()).toContain(
      'undefined label "nowhere"',
    )
  })

  it('rejects bad directives and bad .org addresses', () => {
    expect(errorsOf('.foo 1').join()).toContain('unknown directive ".foo"')
    expect(errorsOf('.org nope').join()).toContain('.org needs a number')
    expect(errorsOf('.org 999').join()).toContain('outside memory')
  })

  it('range-checks data values', () => {
    expect(errorsOf('.byte 256').join()).toContain('does not fit a byte')
    expect(errorsOf('.word 300').join()).toContain('does not fit a 8-bit word')
  })

  it('detects overlapping writes from .org', () => {
    const source = 'HLT\n.org 0\n.word 9'
    expect(errorsOf(source).join()).toContain('address 0 written twice')
  })

  it('detects programs that exceed memory', () => {
    const source = '.org 255\nLDI R0, #1' // 2 words at 255 -> 255,256
    expect(errorsOf(source).join()).toContain('program does not fit')
  })

  it('reports line and column positions', () => {
    const result = assemble('  HLT\n  LDI R9, #1', isa, model)
    const diag = result.diagnostics.find((d) => d.severity === 'error')
    expect(diag?.line).toBe(2)
    expect(diag?.column).toBe(7) // "R9" starts at column 7
  })

  it('produces no segments when any error exists', () => {
    const result = assemble('HLT\nFOO', isa, model)
    expect(result.ok).toBe(false)
    expect(result.segments).toEqual([])
  })
})

describe('assemble: warnings', () => {
  it('warns about unused labels', () => {
    const result = assemble('lonely: HLT', isa, model)
    expect(result.ok).toBe(true)
    expect(
      result.diagnostics.find((d) => d.severity === 'warning')?.message,
    ).toContain('label "lonely" is never used')
  })
})
