import { maskOf, type MachineModel } from './machineModel'
import { TEMP_COUNT, type Dst, type MicroOp, type Src } from './microOps'

export interface MachineState {
  model: MachineModel
  /** Bank name -> register values (masked to bank width). */
  banks: Record<string, number[]>
  /** Memory name -> word values (masked to memory width). */
  memories: Record<string, number[]>
  /** Flag name -> value. */
  flags: Record<string, boolean>
  pc: number
  /** Per-sequence scratch temporaries (cleared at sequence start). */
  temps: number[]
  halted: boolean
}

export type ExecOutcome = { ok: true } | { ok: false; error: string }

export function createState(model: MachineModel): MachineState {
  return {
    model,
    banks: Object.fromEntries(
      model.banks.map((b) => [b.name, new Array<number>(b.count).fill(0)]),
    ),
    memories: Object.fromEntries(
      model.memories.map((m) => [m.name, new Array<number>(m.size).fill(0)]),
    ),
    flags: Object.fromEntries(model.flags.map((f) => [f, false])),
    pc: 0,
    temps: new Array<number>(TEMP_COUNT).fill(0),
    halted: false,
  }
}

class ExecError extends Error {}

const u32 = (v: number) => v >>> 0

function resolveIndex(
  index:
    { kind: 'literal'; value: number } | { kind: 'operand'; field: string },
  operands: Record<string, number>,
): number {
  if (index.kind === 'literal') return index.value
  const value = operands[index.field]
  if (value === undefined) {
    throw new ExecError(`unknown operand field "${index.field}"`)
  }
  return value
}

function bankOf(state: MachineState, name: string) {
  const bank = state.banks[name]
  if (!bank) throw new ExecError(`unknown register bank "${name}"`)
  return bank
}

function bankWidth(state: MachineState, name: string): number {
  const decl = state.model.banks.find((b) => b.name === name)
  if (!decl) throw new ExecError(`unknown register bank "${name}"`)
  return decl.width
}

function evalSrc(
  state: MachineState,
  src: Src,
  operands: Record<string, number>,
): number {
  switch (src.kind) {
    case 'const':
      return u32(src.value)
    case 'reg': {
      const bank = bankOf(state, src.bank)
      const index = resolveIndex(src.index, operands)
      const value = bank[index]
      if (value === undefined) {
        throw new ExecError(
          `register index ${index} out of range for bank "${src.bank}"`,
        )
      }
      return value
    }
    case 'pc':
      return state.pc
    case 'temp': {
      const value = state.temps[src.index]
      if (value === undefined) {
        throw new ExecError(`temp index ${src.index} out of range`)
      }
      return value
    }
    case 'operand': {
      const value = operands[src.field]
      if (value === undefined) {
        throw new ExecError(`unknown operand field "${src.field}"`)
      }
      return u32(value)
    }
    case 'flag': {
      const value = state.flags[src.name]
      if (value === undefined) {
        throw new ExecError(`unknown flag "${src.name}"`)
      }
      return value ? 1 : 0
    }
  }
}

/** Writes mask the value to the destination's width. */
function writeDst(
  state: MachineState,
  dst: Dst,
  value: number,
  operands: Record<string, number>,
): void {
  switch (dst.kind) {
    case 'reg': {
      const bank = bankOf(state, dst.bank)
      const index = resolveIndex(dst.index, operands)
      if (index < 0 || index >= bank.length) {
        throw new ExecError(
          `register index ${index} out of range for bank "${dst.bank}"`,
        )
      }
      bank[index] = u32(value & maskOf(bankWidth(state, dst.bank)))
      return
    }
    case 'pc':
      state.pc = u32(value & maskOf(state.model.pc.width))
      return
    case 'temp':
      state.temps[dst.index] = u32(value)
      return
  }
}

function setFlagIfPresent(state: MachineState, name: string, value: boolean) {
  if (name in state.flags) state.flags[name] = value
}

interface AluOutcome {
  result: number
  carry: boolean | null // null = leave C unchanged
}

function aluCompute(
  fn: string,
  a: number,
  b: number,
  width: number,
): AluOutcome {
  const mask = maskOf(width)
  const av = u32(a & mask)
  const bv = u32(b & mask)
  switch (fn) {
    case 'add': {
      const raw = av + bv
      return { result: u32(raw & mask), carry: raw > mask }
    }
    case 'sub':
      // C follows the ARM/6502 convention: set when NO borrow (a >= b).
      return { result: u32((av - bv) & mask), carry: av >= bv }
    case 'and':
      return { result: u32(av & bv & mask), carry: false }
    case 'or':
      return { result: u32((av | bv) & mask), carry: false }
    case 'xor':
      return { result: u32((av ^ bv) & mask), carry: false }
    case 'not':
      return { result: u32(~av & mask), carry: false }
    case 'shl':
      // v1: single-bit shifts; carry = the bit shifted out.
      return {
        result: u32((av << 1) & mask),
        carry: ((av >>> (width - 1)) & 1) === 1,
      }
    case 'shr':
      return { result: u32(av >>> 1), carry: (av & 1) === 1 }
    default:
      throw new ExecError(`unknown ALU function "${fn}"`)
  }
}

const BINARY_FNS = new Set(['add', 'sub', 'and', 'or', 'xor'])

function execOne(
  state: MachineState,
  op: MicroOp,
  operands: Record<string, number>,
): 'continue' | 'halt' {
  switch (op.op) {
    case 'move':
      writeDst(state, op.dst, evalSrc(state, op.src, operands), operands)
      return 'continue'

    case 'alu': {
      if (BINARY_FNS.has(op.fn) && op.b === undefined) {
        throw new ExecError(`ALU function "${op.fn}" needs a second input`)
      }
      const a = evalSrc(state, op.a, operands)
      const b = op.b ? evalSrc(state, op.b, operands) : 0
      const { result, carry } = aluCompute(op.fn, a, b, op.width)
      writeDst(state, op.dst, result, operands)
      if (op.setFlags) {
        setFlagIfPresent(state, 'Z', result === 0)
        setFlagIfPresent(state, 'N', ((result >>> (op.width - 1)) & 1) === 1)
        if (carry !== null) setFlagIfPresent(state, 'C', carry)
      }
      return 'continue'
    }

    case 'load': {
      const memory = state.memories[op.memory]
      if (!memory) throw new ExecError(`unknown memory "${op.memory}"`)
      const addr = evalSrc(state, op.addr, operands)
      const value = memory[addr]
      if (value === undefined) {
        throw new ExecError(
          `address ${addr} out of range for memory "${op.memory}"`,
        )
      }
      writeDst(state, op.dst, value, operands)
      return 'continue'
    }

    case 'store': {
      const memory = state.memories[op.memory]
      if (!memory) throw new ExecError(`unknown memory "${op.memory}"`)
      const decl = state.model.memories.find((m) => m.name === op.memory)
      const addr = evalSrc(state, op.addr, operands)
      if (addr < 0 || addr >= memory.length) {
        throw new ExecError(
          `address ${addr} out of range for memory "${op.memory}"`,
        )
      }
      memory[addr] = u32(
        evalSrc(state, op.src, operands) & maskOf(decl?.width ?? 32),
      )
      return 'continue'
    }

    case 'setFlag': {
      if (!(op.name in state.flags)) {
        throw new ExecError(`unknown flag "${op.name}"`)
      }
      state.flags[op.name] = evalSrc(state, op.src, operands) !== 0
      return 'continue'
    }

    case 'jump':
      state.pc = u32(
        evalSrc(state, op.target, operands) & maskOf(state.model.pc.width),
      )
      return 'continue'

    case 'branch': {
      const flag = state.flags[op.flag]
      if (flag === undefined) throw new ExecError(`unknown flag "${op.flag}"`)
      if (flag === op.ifSet) {
        state.pc = u32(
          evalSrc(state, op.target, operands) & maskOf(state.model.pc.width),
        )
      }
      return 'continue'
    }

    case 'halt':
      state.halted = true
      return 'halt'
  }
}

/**
 * Execute one micro-op sequence (one instruction's behavior).
 * - Temps are cleared at sequence start.
 * - A halted machine ignores the call.
 * - `halt` stops the remaining micro-ops of the sequence.
 * - On error, execution stops; already-applied writes remain (error vectors
 *   only assert the error, not state).
 */
export function executeSequence(
  state: MachineState,
  microOps: MicroOp[],
  operands: Record<string, number> = {},
): ExecOutcome {
  if (state.halted) return { ok: true }
  state.temps.fill(0)
  try {
    for (const op of microOps) {
      if (execOne(state, op, operands) === 'halt') break
    }
    return { ok: true }
  } catch (error) {
    if (error instanceof ExecError) return { ok: false, error: error.message }
    throw error
  }
}
