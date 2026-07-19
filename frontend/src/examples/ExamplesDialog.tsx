import { useEffect, useRef } from 'react'

import './examples.css'
import { useAppStore } from '../app/store'
import { useGraphStore } from '../editor/graphStore'
import { loadProject, parseProjectJson } from '../model/serialize'
import { Button } from '../ui/Button'
import { EXAMPLES, type ExampleDef } from './index'

/**
 * The example picker (native <dialog>). Opening an example replaces the
 * whole project, so a confirm guards non-empty designs.
 */
export function ExamplesDialog() {
  const open = useAppStore((s) => s.examplesOpen)
  const setExamplesOpen = useAppStore((s) => s.setExamplesOpen)
  const setView = useAppStore((s) => s.setView)
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const openExample = (example: ExampleDef) => {
    const parsed = parseProjectJson(JSON.stringify(example.raw))
    if (!parsed.ok) {
      window.alert(`Could not load the example: ${parsed.error}`)
      return
    }
    const hasContent = useGraphStore.getState().nodes.length > 0
    if (
      hasContent &&
      !window.confirm(
        `Open "${parsed.doc.metadata.name}"? It replaces the current project - unsaved changes will be lost.`,
      )
    ) {
      return
    }
    loadProject(parsed.doc)
    setExamplesOpen(false)
    setView('architecture')
  }

  return (
    <dialog
      ref={ref}
      className="examples-dialog"
      onClose={() => setExamplesOpen(false)}
      aria-labelledby="examples-title"
      data-testid="examples-dialog"
    >
      <h2 id="examples-title">Example projects</h2>
      <p className="examples-intro">
        Complete, runnable CPUs - architecture, instruction set, and a demo
        program. Open one, press <strong>Run</strong>, and step through it.
      </p>
      <ul className="examples-list">
        {EXAMPLES.map((example) => (
          <li key={example.id} className="examples-item">
            <div className="examples-text">
              <h3>{example.name}</h3>
              <p className="examples-tagline">{example.tagline}</p>
              <p className="examples-description">{example.description}</p>
            </div>
            <Button
              variant="solid"
              onClick={() => openExample(example)}
              data-testid={`example-open-${example.id}`}
            >
              Open
            </Button>
          </li>
        ))}
      </ul>
      <div className="examples-actions">
        <Button onClick={() => setExamplesOpen(false)} autoFocus>
          Close
        </Button>
      </div>
    </dialog>
  )
}
