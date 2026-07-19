import { z } from 'zod'

import { machineModelSchema, type MachineModel } from './machineModel'
import { microOpSequenceSchema } from './microOps'
import { createState, executeSequence, type MachineState } from './interpret'

const valueMap = z.record(z.string(), z.number().int().min(0))

const setupSchema = z.object({
  /** Full register arrays per bank (length may be shorter; rest stays 0). */
  banks: z.record(z.string(), z.array(z.number().int().min(0))).optional(),
  /** Sparse memory contents: { "MEM": { "0": 5, "12": 255 } } */
  memories: z.record(z.string(), valueMap).optional(),
  flags: z.record(z.string(), z.boolean()).optional(),
  pc: z.number().int().min(0).optional(),
})

const expectSchema = setupSchema.extend({
  halted: z.boolean().optional(),
})

export const vectorSchema = z
  .object({
    name: z.string().min(1),
    /** Overrides the file's defaultModel when present. */
    model: machineModelSchema.optional(),
    setup: setupSchema.optional(),
    /** Sequences executed in order (each models one instruction's behavior). */
    run: z.array(
      z.object({
        operands: z.record(z.string(), z.number().int()).optional(),
        microOps: microOpSequenceSchema,
      }),
    ),
    expect: expectSchema.optional(),
    /** Substring that must appear in the execution error. */
    expectError: z.string().optional(),
  })
  .refine((v) => (v.expect === undefined) !== (v.expectError === undefined), {
    message: 'vector must have exactly one of expect / expectError',
  })

export const vectorFileSchema = z.object({
  description: z.string(),
  defaultModel: machineModelSchema,
  vectors: z.array(vectorSchema),
})

export type ConformanceVector = z.infer<typeof vectorSchema>
export type ConformanceFile = z.infer<typeof vectorFileSchema>

export function applySetup(
  state: MachineState,
  setup: z.infer<typeof setupSchema>,
): void {
  for (const [bank, values] of Object.entries(setup.banks ?? {})) {
    const target = state.banks[bank]
    if (!target) throw new Error(`setup: unknown bank "${bank}"`)
    values.forEach((v, i) => {
      target[i] = v
    })
  }
  for (const [mem, cells] of Object.entries(setup.memories ?? {})) {
    const target = state.memories[mem]
    if (!target) throw new Error(`setup: unknown memory "${mem}"`)
    for (const [addr, value] of Object.entries(cells)) {
      target[Number(addr)] = value
    }
  }
  for (const [flag, value] of Object.entries(setup.flags ?? {})) {
    if (!(flag in state.flags)) throw new Error(`setup: unknown flag "${flag}"`)
    state.flags[flag] = value
  }
  if (setup.pc !== undefined) state.pc = setup.pc
}

/** Compare partial expectations; returns human-readable mismatches. */
export function compareExpect(
  state: MachineState,
  expect: z.infer<typeof expectSchema>,
): string[] {
  const problems: string[] = []
  for (const [bank, values] of Object.entries(expect.banks ?? {})) {
    values.forEach((want, i) => {
      const got = state.banks[bank]?.[i]
      if (got !== want) problems.push(`${bank}[${i}] = ${got}, want ${want}`)
    })
  }
  for (const [mem, cells] of Object.entries(expect.memories ?? {})) {
    for (const [addr, want] of Object.entries(cells)) {
      const got = state.memories[mem]?.[Number(addr)]
      if (got !== want) problems.push(`${mem}[${addr}] = ${got}, want ${want}`)
    }
  }
  for (const [flag, want] of Object.entries(expect.flags ?? {})) {
    const got = state.flags[flag]
    if (got !== want) problems.push(`flag ${flag} = ${got}, want ${want}`)
  }
  if (expect.pc !== undefined && state.pc !== expect.pc) {
    problems.push(`pc = ${state.pc}, want ${expect.pc}`)
  }
  if (expect.halted !== undefined && state.halted !== expect.halted) {
    problems.push(`halted = ${state.halted}, want ${expect.halted}`)
  }
  return problems
}

export type VectorResult = { name: string; problems: string[] }

/** Run one vector against the reference executor. */
export function runVector(
  vector: ConformanceVector,
  defaultModel: MachineModel,
): VectorResult {
  const state = createState(vector.model ?? defaultModel)
  if (vector.setup) applySetup(state, vector.setup)

  let error: string | null = null
  for (const step of vector.run) {
    const outcome = executeSequence(state, step.microOps, step.operands ?? {})
    if (!outcome.ok) {
      error = outcome.error
      break
    }
  }

  if (vector.expectError !== undefined) {
    if (error === null) {
      return { name: vector.name, problems: ['expected an error, got none'] }
    }
    if (!error.includes(vector.expectError)) {
      return {
        name: vector.name,
        problems: [`error "${error}" does not contain "${vector.expectError}"`],
      }
    }
    return { name: vector.name, problems: [] }
  }

  if (error !== null) {
    return { name: vector.name, problems: [`unexpected error: ${error}`] }
  }
  return {
    name: vector.name,
    problems: vector.expect ? compareExpect(state, vector.expect) : [],
  }
}
