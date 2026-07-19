import { fieldMaxValue, packField } from '../isa/encoding'
import type { Instruction, IsaDefinition, OperandSlot } from '../isa/isaModel'
import { maskOf, type MachineModel } from '../machine/machineModel'
import { matchRegister, parseNumber, registerNames } from './syntax'

export interface AsmDiagnostic {
  severity: 'error' | 'warning'
  message: string
  /** 1-based. */
  line: number
  /** 1-based column of the offending token (best effort). */
  column: number
}

export interface AsmSegment {
  address: number
  values: number[]
}

export interface SourceMapEntry {
  address: number
  /** 1-based source line the words at `address` came from. */
  line: number
  /** How many words this statement emitted. */
  words: number
}

export interface AssembleResult {
  /** True when there are no error diagnostics. */
  ok: boolean
  diagnostics: AsmDiagnostic[]
  /** Sorted, non-overlapping memory segments (empty when not ok). */
  segments: AsmSegment[]
  /** address ↔ source line map for debugger integration */
  sourceMap: SourceMapEntry[]
  /** Resolved label addresses (lower-cased names). */
  labels: Record<string, number>
}

// ---------------------------------------------------------------------------

interface Operand {
  text: string
  column: number
}

type Statement =
  | {
      kind: 'instruction'
      instr: Instruction
      operands: Operand[]
      line: number
      column: number
      address: number
    }
  | {
      kind: 'data'
      directive: '.word' | '.byte'
      values: Operand[]
      line: number
      address: number
    }

const LABEL_RE = /^([A-Za-z_][A-Za-z0-9_]*)\s*:/
const MNEMONIC_RE = /^([A-Za-z_.][A-Za-z0-9_.]*)/

/** Split an operand list on commas, tracking each operand's column. */
function splitOperands(text: string, baseColumn: number): Operand[] {
  const result: Operand[] = []
  let start = 0
  for (let i = 0; i <= text.length; i++) {
    if (i === text.length || text[i] === ',') {
      const raw = text.slice(start, i)
      const trimmedStart = start + (raw.length - raw.trimStart().length)
      const trimmed = raw.trim()
      result.push({ text: trimmed, column: baseColumn + trimmedStart })
      start = i + 1
    }
  }
  // A trailing/blank-only split means an empty operand (syntax error upstream)
  return result
}

export function assemble(
  source: string,
  isa: IsaDefinition,
  model: MachineModel,
): AssembleResult {
  const diagnostics: AsmDiagnostic[] = []
  const error = (line: number, column: number, message: string) =>
    diagnostics.push({ severity: 'error', message, line, column })
  const warning = (line: number, column: number, message: string) =>
    diagnostics.push({ severity: 'warning', message, line, column })

  const memory = model.memories.find((m) => m.name === model.programMemory)
  const memSize = memory?.size ?? 65536
  const wordMask = maskOf(memory?.width ?? 32)

  const byMnemonic = new Map(
    isa.instructions.map((i) => [i.mnemonic.toLowerCase(), i]),
  )

  const labels = new Map<
    string,
    { address: number; line: number; used: boolean }
  >()
  const statements: Statement[] = []

  // ---- Pass 1: parse, place, collect labels ----
  let counter = 0
  const lines = source.split(/\r?\n/)
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lineIndex + 1
    let text = lines[lineIndex] ?? ''
    const commentStart = text.indexOf(';')
    if (commentStart >= 0) text = text.slice(0, commentStart)

    let column = 1
    const advance = (n: number) => {
      text = text.slice(n)
      column += n
    }
    const skipSpace = () => {
      const trimmed = text.trimStart()
      advance(text.length - trimmed.length)
    }

    // Labels (possibly several on one line)
    skipSpace()
    for (;;) {
      const match = LABEL_RE.exec(text)
      if (!match || match[1] === undefined) break
      const name = match[1]
      const key = name.toLowerCase()
      const existing = labels.get(key)
      if (existing) {
        error(
          line,
          column,
          `duplicate label "${name}" (first defined on line ${existing.line})`,
        )
      } else {
        labels.set(key, { address: counter, line, used: false })
      }
      advance(match[0].length)
      skipSpace()
    }

    if (text.length === 0) continue

    // Directive or instruction
    const mnemonicMatch = MNEMONIC_RE.exec(text)
    if (!mnemonicMatch || mnemonicMatch[1] === undefined) {
      error(line, column, `cannot parse "${text.trim()}"`)
      continue
    }
    const word = mnemonicMatch[1]
    const wordColumn = column
    advance(word.length)
    skipSpace()
    const rest = text.trim()
    const restColumn = column + (text.length - text.trimStart().length)

    if (word.startsWith('.')) {
      const directive = word.toLowerCase()
      if (directive === '.org') {
        const value = parseNumber(rest)
        if (rest.length === 0 || value === null) {
          error(line, restColumn, `.org needs a number address, got "${rest}"`)
        } else if (value >= memSize) {
          error(
            line,
            restColumn,
            `.org address ${value} is outside memory "${model.programMemory}" (${memSize} words)`,
          )
        } else {
          counter = value
        }
      } else if (directive === '.word' || directive === '.byte') {
        if (rest.length === 0) {
          error(line, restColumn, `${directive} needs at least one value`)
          continue
        }
        const values = splitOperands(rest, restColumn)
        statements.push({
          kind: 'data',
          directive: directive as '.word' | '.byte',
          values,
          line,
          address: counter,
        })
        counter += values.length
      } else {
        error(
          line,
          wordColumn,
          `unknown directive "${word}" (supported: .org, .word, .byte)`,
        )
      }
      continue
    }

    const instr = byMnemonic.get(word.toLowerCase())
    if (!instr) {
      error(
        line,
        wordColumn,
        `unknown instruction "${word}" - this ISA defines: ${
          [...byMnemonic.values()].map((i) => i.mnemonic).join(', ') || '(none)'
        }`,
      )
      continue
    }

    const operands = rest.length === 0 ? [] : splitOperands(rest, restColumn)
    if (operands.some((o) => o.text.length === 0)) {
      error(line, restColumn, 'empty operand (stray comma?)')
      continue
    }
    if (operands.length !== instr.operands.length) {
      error(
        line,
        restColumn,
        `${instr.mnemonic} expects ${instr.operands.length} operand(s), got ${operands.length}`,
      )
      continue
    }

    statements.push({
      kind: 'instruction',
      instr,
      operands,
      line,
      column: wordColumn,
      address: counter,
    })
    counter += instr.words
  }

  // ---- Pass 2: resolve and encode ----
  const resolveValue = (operand: Operand, line: number): number | null => {
    let text = operand.text
    if (text.startsWith('#')) text = text.slice(1).trim()
    const num = parseNumber(text)
    if (num !== null) return num
    if (IDENT_ONLY.test(text)) {
      const label = labels.get(text.toLowerCase())
      if (label) {
        label.used = true
        return label.address
      }
      error(line, operand.column, `undefined label "${text}"`)
      return null
    }
    error(line, operand.column, `cannot parse value "${operand.text}"`)
    return null
  }

  const matchOperand = (
    slot: OperandSlot,
    operand: Operand,
    instr: Instruction,
    line: number,
  ): number | null => {
    const text = operand.text
    if (slot.kind === 'register') {
      const bank = model.banks.find((b) => b.name === slot.bank)
      if (!bank) {
        error(
          line,
          operand.column,
          `instruction ${instr.mnemonic}: operand "${slot.name}" references unknown bank "${slot.bank ?? ''}" - fix the ISA definition`,
        )
        return null
      }
      const index = matchRegister(text, bank)
      if (index === null) {
        const names = registerNames(bank)
        error(
          line,
          operand.column,
          `expected a "${bank.name}" register (${names[0]}${names.length > 1 ? `…${names[names.length - 1]}` : ''}), got "${text}"`,
        )
        return null
      }
      return index
    }
    if (slot.kind === 'immediate') {
      if (!text.startsWith('#')) {
        error(
          line,
          operand.column,
          `operand "${slot.name}" is an immediate - write it as #${text}`,
        )
        return null
      }
      return resolveValue(operand, line)
    }
    // address
    if (text.startsWith('#')) {
      error(
        line,
        operand.column,
        `operand "${slot.name}" is an address - write it without '#'`,
      )
      return null
    }
    return resolveValue(operand, line)
  }

  const image = new Map<number, { value: number; line: number }>()
  const sourceMap: SourceMapEntry[] = []

  const emit = (address: number, values: number[], line: number): void => {
    if (address < 0 || address + values.length > memSize) {
      error(
        line,
        1,
        `program does not fit: words ${address}-${address + values.length - 1} exceed memory "${model.programMemory}" (${memSize} words)`,
      )
      return
    }
    for (const [i, value] of values.entries()) {
      const existing = image.get(address + i)
      if (existing) {
        error(
          line,
          1,
          `address ${address + i} written twice (previously from line ${existing.line}) - check .org directives`,
        )
        return
      }
      image.set(address + i, { value, line })
    }
    sourceMap.push({ address, line, words: values.length })
  }

  for (const stmt of statements) {
    if (stmt.kind === 'data') {
      const values: number[] = []
      let bad = false
      for (const operand of stmt.values) {
        const value = resolveValue(operand, stmt.line)
        if (value === null) {
          bad = true
          continue
        }
        const limit = stmt.directive === '.byte' ? 255 : wordMask
        if (value > limit) {
          error(
            stmt.line,
            operand.column,
            `value ${value} does not fit ${stmt.directive === '.byte' ? 'a byte' : `a ${memory?.width ?? 32}-bit word`}`,
          )
          bad = true
          continue
        }
        values.push(value & wordMask)
      }
      if (!bad) emit(stmt.address, values, stmt.line)
      continue
    }

    // Instruction
    let words: number[] = new Array<number>(stmt.instr.words).fill(0)
    let bad = false
    try {
      words = packField(
        words,
        { word: 0, ...isa.opcodeField },
        stmt.instr.opcode,
      )
    } catch {
      error(
        stmt.line,
        stmt.column,
        `opcode ${stmt.instr.opcode} of ${stmt.instr.mnemonic} does not fit the opcode field - fix the ISA definition`,
      )
      continue
    }
    for (const [i, slot] of stmt.instr.operands.entries()) {
      const operand = stmt.operands[i]
      if (!operand) continue
      const value = matchOperand(slot, operand, stmt.instr, stmt.line)
      if (value === null) {
        bad = true
        continue
      }
      if (value > fieldMaxValue(slot.field)) {
        error(
          stmt.line,
          operand.column,
          `value ${value} does not fit operand "${slot.name}" (${slot.field.width} bit${slot.field.width === 1 ? '' : 's'}, max ${fieldMaxValue(slot.field)})`,
        )
        bad = true
        continue
      }
      try {
        words = packField(words, slot.field, value)
      } catch {
        error(
          stmt.line,
          operand.column,
          `operand "${slot.name}" does not fit instruction ${stmt.instr.mnemonic} - fix the ISA encoding`,
        )
        bad = true
      }
    }
    if (!bad) emit(stmt.address, words, stmt.line)
  }

  // Unused labels are worth a nudge
  for (const [name, label] of labels) {
    if (!label.used) {
      warning(label.line, 1, `label "${name}" is never used`)
    }
  }

  const ok = !diagnostics.some((d) => d.severity === 'error')

  // Coalesce the flat image into sorted contiguous segments
  const segments: AsmSegment[] = []
  if (ok) {
    const addresses = [...image.keys()].sort((a, b) => a - b)
    for (const addr of addresses) {
      const cell = image.get(addr)
      if (cell === undefined) continue
      const last = segments[segments.length - 1]
      if (last && last.address + last.values.length === addr) {
        last.values.push(cell.value)
      } else {
        segments.push({ address: addr, values: [cell.value] })
      }
    }
  }

  sourceMap.sort((a, b) => a.address - b.address)

  return {
    ok,
    diagnostics,
    segments: ok ? segments : [],
    sourceMap: ok ? sourceMap : [],
    labels: Object.fromEntries(
      [...labels.entries()].map(([name, l]) => [name, l.address]),
    ),
  }
}

const IDENT_ONLY = /^[A-Za-z_][A-Za-z0-9_]*$/
