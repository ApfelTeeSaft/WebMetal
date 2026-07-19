import type { MachineModel } from '../machine/machineModel'
import type { MicroOp, Src } from '../machine/microOps'
import { fieldFitsWord, fieldMaxValue, fieldsOverlap } from './encoding'
import type { BitField, Instruction, IsaDefinition } from './isaModel'

export interface IsaDiagnostic {
  severity: 'error' | 'warning'
  message: string
  instructionId?: string
}

/** Operand-field names a micro-op reads (kind "operand" sources/indexes). */
function operandRefsOf(op: MicroOp): string[] {
  const refs: string[] = []
  const fromSrc = (src: Src | undefined) => {
    if (!src) return
    if (src.kind === 'operand') refs.push(src.field)
    if (src.kind === 'reg' && src.index.kind === 'operand') {
      refs.push(src.index.field)
    }
  }
  const fromDst = (
    dst: { kind: string; index?: unknown } & Record<string, unknown>,
  ) => {
    if (dst.kind === 'reg') {
      const index = dst['index'] as { kind: string; field?: string }
      if (index.kind === 'operand' && index.field) refs.push(index.field)
    }
  }
  switch (op.op) {
    case 'move':
      fromSrc(op.src)
      fromDst(op.dst)
      break
    case 'alu':
      fromSrc(op.a)
      fromSrc(op.b)
      fromDst(op.dst)
      break
    case 'load':
      fromSrc(op.addr)
      fromDst(op.dst)
      break
    case 'store':
      fromSrc(op.addr)
      fromSrc(op.src)
      break
    case 'setFlag':
      fromSrc(op.src)
      break
    case 'jump':
      fromSrc(op.target)
      break
    case 'branch':
      fromSrc(op.target)
      break
    case 'halt':
      break
  }
  return refs
}

/** Names of banks/memories/flags a micro-op references. */
function componentRefsOf(op: MicroOp): {
  banks: string[]
  memories: string[]
  flags: string[]
} {
  const banks: string[] = []
  const memories: string[] = []
  const flags: string[] = []
  const fromSrc = (src: Src | undefined) => {
    if (!src) return
    if (src.kind === 'reg') banks.push(src.bank)
    if (src.kind === 'flag') flags.push(src.name)
  }
  switch (op.op) {
    case 'move':
      fromSrc(op.src)
      if (op.dst.kind === 'reg') banks.push(op.dst.bank)
      break
    case 'alu':
      fromSrc(op.a)
      fromSrc(op.b)
      if (op.dst.kind === 'reg') banks.push(op.dst.bank)
      break
    case 'load':
      memories.push(op.memory)
      fromSrc(op.addr)
      if (op.dst.kind === 'reg') banks.push(op.dst.bank)
      break
    case 'store':
      memories.push(op.memory)
      fromSrc(op.addr)
      fromSrc(op.src)
      break
    case 'setFlag':
      flags.push(op.name)
      fromSrc(op.src)
      break
    case 'jump':
      fromSrc(op.target)
      break
    case 'branch':
      flags.push(op.flag)
      fromSrc(op.target)
      break
    case 'halt':
      break
  }
  return { banks, memories, flags }
}

function validateInstruction(
  instr: Instruction,
  isa: IsaDefinition,
  model: MachineModel | null,
  push: (d: IsaDiagnostic) => void,
): void {
  const tag = (severity: 'error' | 'warning', message: string) =>
    push({
      severity,
      message: `${instr.mnemonic}: ${message}`,
      instructionId: instr.id,
    })

  const wordWidth = model
    ? (model.memories.find((m) => m.name === model.programMemory)?.width ?? 32)
    : 32

  // Opcode value fits the shared field
  const opcodeField: BitField = { word: 0, ...isa.opcodeField }
  if (instr.opcode > fieldMaxValue(opcodeField)) {
    tag(
      'error',
      `opcode ${instr.opcode} does not fit the ${isa.opcodeField.width}-bit opcode field`,
    )
  }

  // Operand fields: inside the instruction, inside their word, no overlaps
  const fields: { name: string; field: BitField }[] = [
    { name: 'opcode', field: opcodeField },
  ]
  const seenNames = new Set<string>()
  for (const operand of instr.operands) {
    if (seenNames.has(operand.name.toLowerCase())) {
      tag('error', `duplicate operand name "${operand.name}"`)
    }
    seenNames.add(operand.name.toLowerCase())

    if (operand.field.word >= instr.words) {
      tag(
        'error',
        `operand "${operand.name}" lives in word ${operand.field.word}, but the instruction is only ${instr.words} word(s) long`,
      )
    }
    if (!fieldFitsWord(operand.field, wordWidth)) {
      tag(
        'error',
        `operand "${operand.name}" (offset ${operand.field.offset}, width ${operand.field.width}) does not fit a ${wordWidth}-bit word`,
      )
    }
    for (const prev of fields) {
      if (fieldsOverlap(prev.field, operand.field)) {
        tag(
          'error',
          `operand "${operand.name}" overlaps ${prev.name === 'opcode' ? 'the opcode field' : `operand "${prev.name}"`}`,
        )
      }
    }
    fields.push({ name: operand.name, field: operand.field })

    // Kind-specific checks against the model
    if (operand.kind === 'register') {
      if (!operand.bank) {
        tag('error', `register operand "${operand.name}" has no bank selected`)
      } else if (model) {
        const bank = model.banks.find((b) => b.name === operand.bank)
        if (!bank) {
          tag(
            'error',
            `register operand "${operand.name}" references unknown bank "${operand.bank}"`,
          )
        } else if (fieldMaxValue(operand.field) < bank.count - 1) {
          tag(
            'warning',
            `operand "${operand.name}" is ${operand.field.width} bit(s) wide but bank "${operand.bank}" has ${bank.count} registers - not all are addressable`,
          )
        }
      }
    }
    if (operand.kind === 'address' && model) {
      const mem = model.memories.find((m) => m.name === model.programMemory)
      if (mem && fieldMaxValue(operand.field) < mem.size - 1) {
        tag(
          'warning',
          `address operand "${operand.name}" (${operand.field.width} bits) cannot reach all ${mem.size} words of "${mem.name}"`,
        )
      }
    }
  }

  if (!fieldFitsWord(opcodeField, wordWidth)) {
    tag(
      'error',
      `the opcode field (offset ${isa.opcodeField.offset}, width ${isa.opcodeField.width}) does not fit a ${wordWidth}-bit program-memory word`,
    )
  }

  // Behavior checks
  if (instr.microOps.length === 0) {
    tag('warning', 'has no micro-ops - it will execute as a no-op')
  }
  const operandNames = new Set(instr.operands.map((o) => o.name))
  for (const [i, op] of instr.microOps.entries()) {
    for (const ref of operandRefsOf(op)) {
      if (!operandNames.has(ref)) {
        tag(
          'error',
          `micro-op #${i + 1} references operand "${ref}", which this instruction does not have`,
        )
      }
    }
    if (model) {
      const refs = componentRefsOf(op)
      for (const bank of refs.banks) {
        if (!model.banks.some((b) => b.name === bank)) {
          tag(
            'error',
            `micro-op #${i + 1} references unknown register bank "${bank}"`,
          )
        }
      }
      for (const memory of refs.memories) {
        if (!model.memories.some((m) => m.name === memory)) {
          tag(
            'error',
            `micro-op #${i + 1} references unknown memory "${memory}"`,
          )
        }
      }
      for (const flag of refs.flags) {
        if (!model.flags.includes(flag)) {
          tag('error', `micro-op #${i + 1} references unknown flag "${flag}"`)
        }
      }
    }
  }

  // flagsAffected is documentation; verify against the model when possible
  if (model) {
    for (const flag of instr.flagsAffected) {
      if (!model.flags.includes(flag)) {
        tag(
          'warning',
          `flagsAffected lists "${flag}", which the design does not define`,
        )
      }
    }
  }
}

export function validateIsa(
  isa: IsaDefinition,
  model: MachineModel | null,
): IsaDiagnostic[] {
  const diagnostics: IsaDiagnostic[] = []
  const push = (d: IsaDiagnostic) => diagnostics.push(d)

  // Mnemonic and opcode uniqueness across the ISA
  const byMnemonic = new Map<string, Instruction>()
  const byOpcode = new Map<number, Instruction>()
  for (const instr of isa.instructions) {
    const key = instr.mnemonic.toLowerCase()
    const nameClash = byMnemonic.get(key)
    if (nameClash) {
      push({
        severity: 'error',
        message: `duplicate mnemonic "${instr.mnemonic}"`,
        instructionId: instr.id,
      })
    } else {
      byMnemonic.set(key, instr)
    }
    const opcodeClash = byOpcode.get(instr.opcode)
    if (opcodeClash) {
      push({
        severity: 'error',
        message: `${instr.mnemonic}: opcode ${instr.opcode} collides with "${opcodeClash.mnemonic}"`,
        instructionId: instr.id,
      })
    } else {
      byOpcode.set(instr.opcode, instr)
    }
  }

  for (const instr of isa.instructions) {
    validateInstruction(instr, isa, model, push)
  }

  return diagnostics
}
