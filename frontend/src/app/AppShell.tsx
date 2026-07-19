import { ReactFlowProvider } from '@xyflow/react'
import { useCallback, type DragEvent } from 'react'

import './shell.css'
import { GraphCanvas } from '../editor/GraphCanvas'
import { DebuggerView } from '../emulator/DebuggerView'
import { ExamplesDialog } from '../examples/ExamplesDialog'
import { IsaDesigner } from '../isa/IsaDesigner'
import { importProjectText, readFileAsText } from '../model/fileIO'
import { AboutDialog } from './AboutDialog'
import { HelpDialog } from './HelpDialog'
import { BottomPanel, InspectorPanel, ToolboxPanel } from './panels'
import { useGlobalShortcuts } from './shortcuts'
import { useAppStore } from './store'
import { Toolbar } from './Toolbar'

export function AppShell() {
  const view = useAppStore((s) => s.view)
  useGlobalShortcuts()
  const onDragOver = useCallback((event: DragEvent) => {
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  const onDrop = useCallback((event: DragEvent) => {
    const file = Array.from(event.dataTransfer.files).find(
      (f) => f.name.endsWith('.json') || f.type === 'application/json',
    )
    if (!file) return
    event.preventDefault()
    void readFileAsText(file)
      .then(importProjectText)
      .catch(() => window.alert('Could not read the dropped file.'))
  }, [])

  return (
    <div className="shell" onDragOver={onDragOver} onDrop={onDrop}>
      <Toolbar />
      <ReactFlowProvider>
        <div className="shell-body">
          {view === 'architecture' ? <ToolboxPanel /> : null}
          <div className="shell-center">
            {/* The canvas stays mounted in ISA view to preserve its state;
                it is simply hidden. */}
            <div
              className="shell-canvas-slot"
              style={view === 'architecture' ? undefined : { display: 'none' }}
            >
              <GraphCanvas />
            </div>
            {view === 'isa' ? <IsaDesigner /> : null}
            {view === 'run' ? <DebuggerView /> : null}
            {view === 'architecture' || view === 'run' ? <BottomPanel /> : null}
          </div>
          <InspectorPanel />
        </div>
      </ReactFlowProvider>
      <AboutDialog />
      <ExamplesDialog />
      <HelpDialog />
    </div>
  )
}
