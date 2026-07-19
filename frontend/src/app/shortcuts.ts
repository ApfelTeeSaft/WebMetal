/**
 * Global keyboard shortcuts, attached once from the AppShell.
 *
 * Rules of engagement:
 *  - Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) drive the graph/ISA history - but
 *    never while focus is in a text control or the CodeMirror editor, which
 *    keep their own native undo.
 *  - Ctrl+S (export) and Ctrl+Enter (run) work everywhere: both are safe to
 *    take over and most wanted mid-typing.
 *  - Delete/Backspace on the canvas is handled by React Flow itself.
 *
 * The mapping is documented for users in the Help dialog - keep the two in
 * sync when changing anything here.
 */
import { useEffect } from 'react'

import { useDebugStore } from '../emulator/debugStore'
import { useGraphStore } from '../editor/graphStore'
import { useHistoryStore } from '../model/history'
import { downloadProjectFile } from '../model/fileIO'
import { snapshotProject } from '../model/serialize'
import { useAppStore } from './store'

/** Is the event target a control with its own editing/undo behavior? */
function inTextControl(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      'input, textarea, select, [contenteditable="true"], .cm-editor',
    ) !== null
  )
}

export const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iP/.test(navigator.platform)

/** Platform label for the primary modifier, for UI display. */
export const MOD_LABEL = IS_MAC ? '⌘' : 'Ctrl'

export function handleShortcut(event: KeyboardEvent): void {
  const mod = event.metaKey || event.ctrlKey
  const key = event.key.toLowerCase()

  // Work-anywhere shortcuts.
  if (mod && key === 's') {
    event.preventDefault()
    downloadProjectFile(snapshotProject())
    return
  }
  if (mod && key === 'enter') {
    event.preventDefault()
    useAppStore.getState().setView('run')
    void useDebugStore.getState().loadIntoEngine()
    return
  }
  if (event.key === 'F8') {
    event.preventDefault()
    useDebugStore.getState().stepOnce()
    return
  }
  if (event.key === 'F9') {
    event.preventDefault()
    const debug = useDebugStore.getState()
    if (debug.status === 'running') debug.pause()
    else debug.startRun()
    return
  }

  // Everything below yields to text editing (native undo, native input).
  if (inTextControl(event.target)) return

  if (mod && key === 'z' && !event.shiftKey) {
    event.preventDefault()
    useHistoryStore.getState().undo()
    return
  }
  if (mod && (key === 'y' || (key === 'z' && event.shiftKey))) {
    event.preventDefault()
    useHistoryStore.getState().redo()
    return
  }
  if (mod && key === 'd') {
    event.preventDefault()
    if (useAppStore.getState().view === 'architecture') {
      useGraphStore.getState().duplicateSelection()
    }
    return
  }
  if (event.key === '?' && !mod) {
    useAppStore.getState().setHelpOpen(true)
  }
}

/** Attach the global shortcut handler for the lifetime of the app shell. */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])
}
