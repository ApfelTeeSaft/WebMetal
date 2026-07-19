import { z } from 'zod'

import { identifierSchema, widthSchema } from './machineModel'

/** How many per-sequence scratch temporaries exist (T0..T3, 32-bit). */
export const TEMP_COUNT = 4

const uint32Schema = z.number().int().min(0).max(0xffffffff)

const tempIndexSchema = z
  .number()
  .int()
  .min(0)
  .max(TEMP_COUNT - 1)

/** Register index within a bank: fixed, or taken from a decoded operand. */
export const srcIndexSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('literal'), value: z.number().int().min(0) }),
  z.object({ kind: z.literal('operand'), field: identifierSchema }),
])

/** Value sources. */
export const srcSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('const'), value: uint32Schema }),
  z.object({
    kind: z.literal('reg'),
    bank: identifierSchema,
    index: srcIndexSchema,
  }),
  z.object({ kind: z.literal('pc') }),
  z.object({ kind: z.literal('temp'), index: tempIndexSchema }),
  /** A decoded operand field of the current instruction (e.g. an immediate). */
  z.object({ kind: z.literal('operand'), field: identifierSchema }),
  /** A flag read as 0 or 1. */
  z.object({ kind: z.literal('flag'), name: identifierSchema }),
])

/** Write destinations. Flags are written via the dedicated setFlag op. */
export const dstSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('reg'),
    bank: identifierSchema,
    index: srcIndexSchema,
  }),
  z.object({ kind: z.literal('pc') }),
  z.object({ kind: z.literal('temp'), index: tempIndexSchema }),
])

/**
 * ALU functions. v1 keeps shifts single-bit (`b` unused for not/shl/shr);
 * carry-in variants (adc/sbc) are reserved for a future model version.
 */
export const aluFnSchema = z.enum([
  'add',
  'sub',
  'and',
  'or',
  'xor',
  'not',
  'shl',
  'shr',
])

export const microOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('move'), dst: dstSchema, src: srcSchema }),
  z.object({
    op: z.literal('alu'),
    fn: aluFnSchema,
    /** Operation width in bits - inputs are truncated to it, result masked. */
    width: widthSchema,
    dst: dstSchema,
    a: srcSchema,
    b: srcSchema.optional(),
    /** Update Z/N/C (those that exist in the model) from the result. */
    setFlags: z.boolean().default(false),
  }),
  z.object({
    op: z.literal('load'),
    memory: identifierSchema,
    dst: dstSchema,
    addr: srcSchema,
  }),
  z.object({
    op: z.literal('store'),
    memory: identifierSchema,
    addr: srcSchema,
    src: srcSchema,
  }),
  z.object({
    op: z.literal('setFlag'),
    name: identifierSchema,
    /** Flag becomes (value != 0). */
    src: srcSchema,
  }),
  z.object({ op: z.literal('jump'), target: srcSchema }),
  z.object({
    op: z.literal('branch'),
    flag: identifierSchema,
    /** Branch taken when the flag equals this value. */
    ifSet: z.boolean(),
    target: srcSchema,
  }),
  z.object({ op: z.literal('halt') }),
])

export const microOpSequenceSchema = z.array(microOpSchema)

export type SrcIndex = z.infer<typeof srcIndexSchema>
export type Src = z.infer<typeof srcSchema>
export type Dst = z.infer<typeof dstSchema>
export type AluFn = z.infer<typeof aluFnSchema>
export type MicroOp = z.infer<typeof microOpSchema>
