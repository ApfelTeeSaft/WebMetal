/**
 * Focused executor tests. The bulk of the semantics is covered by the shared
 * conformance vectors (conformance.test.ts); these tests cover behaviors
 * that are awkward to express there (call-level outcomes, schema guards).
 */
import { describe, expect, it } from 'vitest'

import type { MachineModel } from './machineModel'
import { createState, executeSequence } from './interpret'
import { microOpSchema, type MicroOp } from './microOps'

const model: MachineModel = {
  modelVersion: 1,
  banks: [{ name: 'R', width: 8, count: 2 }],
  memories: [{ name: 'MAIN', size: 16, width: 8 }],
  flags: ['Z', 'N', 'C'],
  pc: { width: 8 },
  programMemory: 'MAIN',
}

const setR0 = (value: number): MicroOp => ({
  op: 'move',
  dst: { kind: 'reg', bank: 'R', index: { kind: 'literal', value: 0 } },
  src: { kind: 'const', value },
})

describe('executeSequence', () => {
  it('creates zeroed state', () => {
    const state = createState(model)
    expect(state.banks['R']).toEqual([0, 0])
    expect(state.memories['MAIN']).toHaveLength(16)
    expect(state.flags).toEqual({ Z: false, N: false, C: false })
    expect(state.pc).toBe(0)
    expect(state.halted).toBe(false)
  })

  it('returns ok:false with a message on execution errors', () => {
    const state = createState(model)
    const outcome = executeSequence(state, [
      {
        op: 'load',
        memory: 'NOPE',
        dst: { kind: 'temp', index: 0 },
        addr: { kind: 'const', value: 0 },
      },
    ])
    expect(outcome).toEqual({ ok: false, error: 'unknown memory "NOPE"' })
  })

  it('is a no-op on a halted machine', () => {
    const state = createState(model)
    expect(executeSequence(state, [{ op: 'halt' }])).toEqual({ ok: true })
    expect(executeSequence(state, [setR0(7)])).toEqual({ ok: true })
    expect(state.banks['R']?.[0]).toBe(0)
  })

  it('only sets flags that exist in the model', () => {
    const noFlags: MachineModel = { ...model, flags: [] }
    const state = createState(noFlags)
    const outcome = executeSequence(state, [
      {
        op: 'alu',
        fn: 'add',
        width: 8,
        dst: { kind: 'temp', index: 0 },
        a: { kind: 'const', value: 0 },
        b: { kind: 'const', value: 0 },
        setFlags: true,
      },
    ])
    expect(outcome.ok).toBe(true)
    expect(state.flags).toEqual({})
  })

  it('rejects binary ALU functions without a second input', () => {
    const state = createState(model)
    const outcome = executeSequence(state, [
      {
        op: 'alu',
        fn: 'add',
        width: 8,
        dst: { kind: 'temp', index: 0 },
        a: { kind: 'const', value: 1 },
        setFlags: false,
      },
    ])
    expect(outcome.ok).toBe(false)
    if (!outcome.ok) expect(outcome.error).toContain('second input')
  })
})

describe('microOpSchema', () => {
  it('accepts every op shape used by the executor', () => {
    const ops: unknown[] = [
      setR0(1),
      { op: 'halt' },
      { op: 'jump', target: { kind: 'pc' } },
      {
        op: 'branch',
        flag: 'Z',
        ifSet: false,
        target: { kind: 'const', value: 0 },
      },
      { op: 'setFlag', name: 'C', src: { kind: 'flag', name: 'Z' } },
    ]
    for (const op of ops) {
      expect(microOpSchema.safeParse(op).success, JSON.stringify(op)).toBe(true)
    }
  })

  it('rejects malformed ops', () => {
    expect(microOpSchema.safeParse({ op: 'move' }).success).toBe(false)
    expect(microOpSchema.safeParse({ op: 'alu', fn: 'mul' }).success).toBe(
      false,
    )
    expect(
      microOpSchema.safeParse({
        op: 'move',
        dst: { kind: 'flag', name: 'Z' }, // flags are not move destinations
        src: { kind: 'const', value: 1 },
      }).success,
    ).toBe(false)
  })
})
