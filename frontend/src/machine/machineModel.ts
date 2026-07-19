import { z } from 'zod'

/** Component names double as assembly-level identifiers. */
export const identifierSchema = z
  .string()
  .regex(
    /^[A-Za-z_][A-Za-z0-9_]*$/,
    'must start with a letter/underscore and contain only letters, digits, underscores',
  )

/** v1 executes with 32-bit arithmetic; widths beyond that are rejected. */
export const widthSchema = z.number().int().min(1).max(32)

export const registerBankSchema = z.object({
  name: identifierSchema,
  width: widthSchema,
  /** Number of registers in the bank; a lone register is a bank of 1. */
  count: z.number().int().min(1).max(64),
  /** Graph node this was compiled from (for UI tracebacks; not semantic). */
  sourceNodeId: z.string().optional(),
})

export const memorySchema = z.object({
  name: identifierSchema,
  /** Number of addressable words. */
  size: z.number().int().min(1).max(65536),
  /** Word width in bits. */
  width: widthSchema,
  sourceNodeId: z.string().optional(),
})

export const machineModelSchema = z.object({
  modelVersion: z.literal(1),
  banks: z.array(registerBankSchema),
  memories: z.array(memorySchema),
  /** Flag names, e.g. ["Z", "N", "C"]. May be empty. */
  flags: z.array(identifierSchema),
  pc: z.object({ width: widthSchema }),
  /** Name of the memory instructions are fetched from. */
  programMemory: identifierSchema,
})

export type RegisterBank = z.infer<typeof registerBankSchema>
export type MemoryDecl = z.infer<typeof memorySchema>
export type MachineModel = z.infer<typeof machineModelSchema>

/** Bit mask for a width (width ≤ 32), as an unsigned 32-bit value. */
export function maskOf(width: number): number {
  return width >= 32 ? 0xffffffff : (1 << width) - 1
}
