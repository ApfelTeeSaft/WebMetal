import type { EditorView } from '@codemirror/view'

import { setExecLineEffect } from './debugExtensions'

let liveView: EditorView | null = null

export function registerEditorView(view: EditorView): void {
  liveView = view
}

export function unregisterEditorView(view: EditorView): void {
  if (liveView === view) liveView = null
}

/** Move the cursor to a 1-based line, scroll it into view, and focus. */
export function goToLine(line: number): void {
  const view = liveView
  if (!view) return
  const clamped = Math.max(1, Math.min(line, view.state.doc.lines))
  const pos = view.state.doc.line(clamped).from
  view.dispatch({
    selection: { anchor: pos },
    scrollIntoView: true,
  })
  view.focus()
}

/** Highlight (or clear) the line whose instruction the pc points at. */
export function setExecLine(line: number | null): void {
  liveView?.dispatch({ effects: setExecLineEffect.of(line) })
}
