import {
  StreamLanguage,
  syntaxHighlighting,
  HighlightStyle,
} from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { tags } from '@lezer/highlight'

import type { IsaDefinition } from '../isa/isaModel'
import type { MachineModel } from '../machine/machineModel'
import { registerNames } from './syntax'

export interface TokenSets {
  mnemonics: Set<string>
  registers: Set<string>
  directives: Set<string>
}

/** Lower-cased word sets the tokenizer classifies against. */
export function buildTokenSets(
  isa: IsaDefinition,
  model: MachineModel | null,
): TokenSets {
  return {
    mnemonics: new Set(isa.instructions.map((i) => i.mnemonic.toLowerCase())),
    registers: new Set(
      (model?.banks ?? []).flatMap((bank) =>
        registerNames(bank).map((n) => n.toLowerCase()),
      ),
    ),
    directives: new Set(['.org', '.word', '.byte']),
  }
}

const NUMBER_RE = /^(?:0[xX][0-9a-fA-F]+|\$[0-9a-fA-F]+|0[bB][01]+|\d+)/
const IDENT_START_RE = /^[A-Za-z_]/
const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*/
const DIRECTIVE_RE = /^\.[A-Za-z_][A-Za-z0-9_]*/

/**
 * Classify one raw word. Exported for tests; the stream tokenizer feeds it.
 * Returns CodeMirror stream-parser token names.
 */
export function classifyWord(
  word: string,
  followedByColon: boolean,
  sets: TokenSets,
): string {
  if (followedByColon) return 'labelName'
  const lower = word.toLowerCase()
  if (sets.mnemonics.has(lower)) return 'keyword'
  if (sets.registers.has(lower)) return 'typeName'
  return 'variableName'
}

/** The language extension (highlight-only; parsing stays in the assembler). */
export function makeAsmLanguage(
  isa: IsaDefinition,
  model: MachineModel | null,
): Extension {
  const sets = buildTokenSets(isa, model)

  const language = StreamLanguage.define<{ unused?: never }>({
    name: 'webmetal-asm',
    startState: () => ({}),
    token(stream) {
      if (stream.eatSpace()) return null
      if (stream.peek() === ';') {
        stream.skipToEnd()
        return 'comment'
      }
      if (stream.match(NUMBER_RE)) return 'number'
      if (stream.match(DIRECTIVE_RE)) {
        return sets.directives.has(stream.current().toLowerCase())
          ? 'meta'
          : 'invalid'
      }
      if (IDENT_START_RE.test(stream.peek() ?? '')) {
        stream.match(IDENT_RE)
        const followedByColon = /^\s*:/.test(stream.string.slice(stream.pos))
        return classifyWord(stream.current(), followedByColon, sets)
      }
      stream.next()
      const ch = stream.current()
      if (ch === '#') return 'operator'
      if (ch === ',' || ch === ':') return 'punctuation'
      return null
    },
  })

  return language
}

/**
 * Token colors via CSS custom properties (defined per theme in index.css),
 * so one HighlightStyle serves both light and dark.
 */
export const asmHighlighting: Extension = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.comment, color: 'var(--asm-comment)', fontStyle: 'italic' },
    { tag: tags.keyword, color: 'var(--asm-mnemonic)', fontWeight: '600' },
    { tag: tags.typeName, color: 'var(--asm-register)' },
    { tag: tags.number, color: 'var(--asm-number)' },
    { tag: tags.labelName, color: 'var(--asm-label)', fontWeight: '600' },
    { tag: tags.meta, color: 'var(--asm-directive)' },
    { tag: tags.variableName, color: 'var(--asm-ident)' },
    { tag: tags.operator, color: 'var(--asm-number)' },
    { tag: tags.invalid, color: 'var(--asm-invalid)' },
  ]),
)
