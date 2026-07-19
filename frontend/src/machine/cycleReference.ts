import type { AsmSegment } from '../asm/assembler'
import { fieldMaxValue } from '../isa/encoding'
import type { IsaDefinition } from '../isa/isaModel'
import { maskOf, type MachineModel } from './machineModel'
import { createState, executeSequence, type MachineState } from './interpret'

export interface ReferenceRun {
  state: MachineState
  /** Instructions completed before stopping. */
  instructions: number
  outcome: 'halted' | 'error' | 'max-steps'
  error?: string
}

/**
 * Load `segments` into the model's program memory and execute the
 * instruction cycle until the machine halts, errors, or `maxSteps`
 * instructions have run (guarding tests against runaway loops).
 */
export function runProgramReference(
  model: MachineModel,
  isa: IsaDefinition,
  segments: AsmSegment[],
  maxSteps = 100_000,
): ReferenceRun {
  const state = createState(model)
  const memory = state.memories[model.programMemory]
  if (!memory) {
    return {
      state,
      instructions: 0,
      outcome: 'error',
      error: `unknown program memory "${model.programMemory}"`,
    }
  }
  for (const segment of segments) {
    for (const [i, value] of segment.values.entries()) {
      memory[segment.address + i] = value
    }
  }

  const fail = (instructions: number, error: string): ReferenceRun => ({
    state,
    instructions,
    outcome: 'error',
    error,
  })

  for (let executed = 0; executed < maxSteps; executed++) {
    if (state.halted)
      return { state, instructions: executed, outcome: 'halted' }

    // Fetch word 0 and decode the opcode.
    const pcNow = state.pc
    if (pcNow >= memory.length) {
      return fail(executed, `fetch address ${pcNow} out of range`)
    }
    const word0 = memory[pcNow] ?? 0
    const opcode =
      (word0 >>> isa.opcodeField.offset) & maskOf(isa.opcodeField.width)
    const def = isa.instructions.find((i) => i.opcode === opcode)
    if (!def) {
      return fail(executed, `unknown opcode ${opcode} at address ${pcNow}`)
    }

    // Fetch the remaining words and extract the operand fields.
    if (pcNow + def.words > memory.length) {
      return fail(
        executed,
        `instruction at address ${pcNow} runs past the end of memory`,
      )
    }
    const operands: Record<string, number> = {}
    for (const slot of def.operands) {
      const word = memory[pcNow + slot.field.word] ?? 0
      operands[slot.name] =
        (word >>> slot.field.offset) & fieldMaxValue(slot.field)
    }

    // Advance the pc past the instruction BEFORE executing (§5).
    state.pc = (pcNow + def.words) & maskOf(model.pc.width)

    const outcome = executeSequence(state, def.microOps, operands)
    if (!outcome.ok) {
      return fail(executed, `${def.mnemonic}: ${outcome.error}`)
    }
  }
  return { state, instructions: maxSteps, outcome: 'max-steps' }
}
