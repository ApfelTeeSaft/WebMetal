import { z } from 'zod'

import { identifierSchema } from '../machine/machineModel'
import { microOpSequenceSchema } from '../machine/microOps'

export const MAX_INSTRUCTION_WORDS = 4
export const MAX_OPERANDS = 3

/** A bit range inside one word of an instruction. offset 0 = LSB. */
export const bitFieldSchema = z.object({
  word: z
    .number()
    .int()
    .min(0)
    .max(MAX_INSTRUCTION_WORDS - 1),
  offset: z.number().int().min(0).max(31),
  width: z.number().int().min(1).max(32),
})

export const operandSlotSchema = z.object({
  /** Field name referenced by micro-ops (kind "operand") and the assembler. */
  name: identifierSchema,
  /**
   * register - matches a register of `bank` (encodes its index)
   * immediate - literal value, written as #n in assembly
   * address   - memory address or label, written as n or a label
   */
  kind: z.enum(['register', 'immediate', 'address']),
  /** Register operands: which bank the operand selects from. */
  bank: identifierSchema.optional(),
  field: bitFieldSchema,
})

export const instructionSchema = z.object({
  /** Stable id for UI selection and diagnostics. */
  id: z.string().min(1),
  mnemonic: identifierSchema,
  /** Value of the shared opcode field identifying this instruction. */
  opcode: z.number().int().min(0),
  /** Total instruction length in program-memory words. */
  words: z.number().int().min(1).max(MAX_INSTRUCTION_WORDS),
  operands: z.array(operandSlotSchema).max(MAX_OPERANDS).default([]),
  /** Documentation: which flags this instruction affects. */
  flagsAffected: z.array(identifierSchema).default([]),
  doc: z.string().default(''),
  /** Execution behavior (see docs/execution-model.md §4). */
  microOps: microOpSequenceSchema.default([]),
})

export const isaSchema = z.object({
  description: z.string().default(''),
  /** Opcode position shared by all instructions; always in word 0. */
  opcodeField: z.object({
    offset: z.number().int().min(0).max(31),
    width: z.number().int().min(1).max(32),
  }),
  instructions: z.array(instructionSchema).default([]),
})

export type BitField = z.infer<typeof bitFieldSchema>
export type OperandSlot = z.infer<typeof operandSlotSchema>
export type Instruction = z.infer<typeof instructionSchema>
export type IsaDefinition = z.infer<typeof isaSchema>

export function defaultIsa(): IsaDefinition {
  return {
    description: '',
    opcodeField: { offset: 0, width: 8 },
    instructions: [],
  }
}

export function newInstruction(existing: Instruction[]): Instruction {
  const used = new Set(existing.map((i) => i.opcode))
  let opcode = 0
  while (used.has(opcode)) opcode++
  const names = new Set(existing.map((i) => i.mnemonic.toLowerCase()))
  let n = existing.length + 1
  let mnemonic = `OP${n}`
  while (names.has(mnemonic.toLowerCase())) mnemonic = `OP${++n}`
  return {
    id: crypto.randomUUID(),
    mnemonic,
    opcode,
    words: 1,
    operands: [],
    flagsAffected: [],
    doc: '',
    microOps: [],
  }
}
