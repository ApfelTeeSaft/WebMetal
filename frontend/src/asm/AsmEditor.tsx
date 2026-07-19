import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands'
import { linter, lintGutter, type Diagnostic } from '@codemirror/lint'
import { Compartment, EditorState } from '@codemirror/state'
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view'
import { useEffect, useMemo, useRef } from 'react'

import { useDebugStore } from '../emulator/debugStore'
import type { IsaDefinition } from '../isa/isaModel'
import type { MachineModel } from '../machine/machineModel'
import { assemble } from './assembler'
import { asmHighlighting, makeAsmLanguage } from './asmLanguage'
import {
  breakpointGutter,
  execLineField,
  setBreakpointLinesEffect,
} from './debugExtensions'
import { registerEditorView, unregisterEditorView } from './editorNav'
import { useProgramStore } from './programStore'

/**
 * The CodeMirror 6 editor bound to one program. The language (from the ISA)
 * and theme flag are swapped through compartments; lint diagnostics come
 * straight from the assembler.
 */

function makeLinter(
  isa: () => IsaDefinition,
  model: () => MachineModel | null,
) {
  return linter((view) => {
    const source = view.state.doc.toString()
    const currentModel = model()
    if (source.trim().length === 0) return []
    if (!currentModel) {
      return [
        {
          from: 0,
          to: 0,
          severity: 'info' as const,
          message:
            'The architecture design does not compile yet - assembly checking is disabled until it does.',
        },
      ]
    }
    const result = assemble(source, isa(), currentModel)
    return result.diagnostics.map((d): Diagnostic => {
      const line = view.state.doc.line(
        Math.max(1, Math.min(d.line, view.state.doc.lines)),
      )
      const from = Math.min(line.from + Math.max(0, d.column - 1), line.to)
      // Highlight to the end of the offending token
      const rest = view.state.doc.sliceString(from, line.to)
      const tokenLength = /^[^\s,]+/.exec(rest)?.[0]?.length ?? 0
      return {
        from,
        to: Math.min(from + Math.max(tokenLength, 1), line.to),
        severity: d.severity,
        message: d.message,
      }
    })
  })
}

export function AsmEditor({
  programId,
  source,
  isa,
  model,
  dark,
}: {
  programId: string
  source: string
  isa: IsaDefinition
  model: MachineModel | null
  dark: boolean
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const compartments = useMemo(
    () => ({ language: new Compartment(), theme: new Compartment() }),
    [],
  )
  // Refs so the (long-lived) linter closure always sees current values.
  const isaRef = useRef(isa)
  const modelRef = useRef(model)
  isaRef.current = isa
  modelRef.current = model
  const programRef = useRef(programId)

  // Create the editor once.
  useEffect(() => {
    if (!hostRef.current) return
    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc:
          useProgramStore
            .getState()
            .programs.find((p) => p.id === programRef.current)?.source ?? '',
        extensions: [
          breakpointGutter((line) =>
            useDebugStore
              .getState()
              .toggleBreakpointLine(programRef.current, line),
          ),
          execLineField,
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          compartments.language.of(
            makeAsmLanguage(isaRef.current, modelRef.current),
          ),
          asmHighlighting,
          lintGutter(),
          makeLinter(
            () => isaRef.current,
            () => modelRef.current,
          ),
          compartments.theme.of(EditorView.theme({}, { dark })),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              useProgramStore
                .getState()
                .updateSource(programRef.current, update.state.doc.toString())
            }
          }),
        ],
      }),
    })
    viewRef.current = view
    registerEditorView(view)
    return () => {
      unregisterEditorView(view)
      viewRef.current = null
      view.destroy()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, [])

  // Swap language when the ISA or model changes.
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartments.language.reconfigure(makeAsmLanguage(isa, model)),
    })
  }, [isa, model, compartments])

  // Follow the app theme.
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: compartments.theme.reconfigure(EditorView.theme({}, { dark })),
    })
  }, [dark, compartments])

  // Switch programs / adopt external source changes (import, restore).
  useEffect(() => {
    programRef.current = programId
    const view = viewRef.current
    if (!view) return
    if (view.state.doc.toString() !== source) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: source },
      })
    }
  }, [programId, source])

  // Mirror the active program's breakpoint lines into the gutter.
  const breakpointLines = useDebugStore((s) => s.breakpointLines)
  useEffect(() => {
    viewRef.current?.dispatch({
      effects: setBreakpointLinesEffect.of(breakpointLines[programId] ?? []),
    })
  }, [breakpointLines, programId])

  return <div ref={hostRef} className="asm-editor" data-testid="asm-editor" />
}
