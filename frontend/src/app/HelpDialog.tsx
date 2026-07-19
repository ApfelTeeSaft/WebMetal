import { useEffect, useRef } from 'react'

import { Button } from '../ui/Button'
import { MOD_LABEL } from './shortcuts'
import { useAppStore } from './store'

/** Getting-started walkthrough + keyboard reference (native <dialog>). */

const REPO_DOCS = 'https://github.com/ApfelTeeSaft/WebMetal/blob/main'

const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: [`${MOD_LABEL}+Z`], action: 'Undo (graph & instruction set)' },
  { keys: [`${MOD_LABEL}+Shift+Z`, `${MOD_LABEL}+Y`], action: 'Redo' },
  { keys: ['Delete', 'Backspace'], action: 'Delete selected blocks/wires' },
  { keys: [`${MOD_LABEL}+D`], action: 'Duplicate selected blocks' },
  { keys: [`${MOD_LABEL}+S`], action: 'Export the project as JSON' },
  { keys: [`${MOD_LABEL}+Enter`], action: 'Assemble & load into the debugger' },
  { keys: ['F8'], action: 'Step one instruction' },
  { keys: ['F9'], action: 'Run / pause' },
  { keys: ['?'], action: 'Open this help' },
]

export function HelpDialog() {
  const open = useAppStore((s) => s.helpOpen)
  const setHelpOpen = useAppStore((s) => s.setHelpOpen)
  const setAboutOpen = useAppStore((s) => s.setAboutOpen)
  const setExamplesOpen = useAppStore((s) => s.setExamplesOpen)
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="help-dialog"
      onClose={() => setHelpOpen(false)}
      aria-labelledby="help-title"
      data-testid="help-dialog"
    >
      <h2 id="help-title">Getting started</h2>
      <ol className="help-steps">
        <li>
          <strong>Design the machine.</strong> Drag blocks from the Toolbox onto
          the canvas - a Program Counter, a Memory, registers, an ALU - and wire
          outputs to inputs. The Problems panel (bottom) flags anything
          structurally wrong.
        </li>
        <li>
          <strong>Define the instruction set.</strong> In the Instruction Set
          tab, give each instruction a mnemonic, an encoding, and its behavior
          as a list of micro-ops (move, ALU, load/store, jump…).
        </li>
        <li>
          <strong>Write a program.</strong> The Assembly panel highlights and
          checks your code against the instruction set you just defined.
        </li>
        <li>
          <strong>Run it.</strong> The Run button assembles the active program
          and opens the debugger: step, set breakpoints in the editor gutter,
          watch registers, flags, and memory, and edit memory while paused.
        </li>
        <li>
          <strong>Keep it.</strong> Your work autosaves in the browser; Export
          writes a single <code>.webmetal.json</code> file that Import (or drag
          &amp; drop) restores exactly - layout included.
        </li>
      </ol>
      <p className="help-hint">
        New here? Open a bundled example - a complete, documented CPU you can
        run immediately and take apart.{' '}
        <Button
          onClick={() => {
            setHelpOpen(false)
            setExamplesOpen(true)
          }}
        >
          Browse examples
        </Button>
      </p>

      <h3>Keyboard shortcuts</h3>
      <table className="help-shortcuts">
        <tbody>
          {SHORTCUTS.map((row) => (
            <tr key={row.action}>
              <td>
                {row.keys.map((k, i) => (
                  <span key={k}>
                    {i > 0 ? ' or ' : null}
                    <kbd>{k}</kbd>
                  </span>
                ))}
              </td>
              <td>{row.action}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="help-hint">
        You can find the source code in the
        repository's{' '}
        <a href={REPO_DOCS} target="_blank" rel="noreferrer">
          main branch
        </a>
        .
      </p>

      <div className="help-actions">
        <Button
          onClick={() => {
            setHelpOpen(false)
            setAboutOpen(true)
          }}
          data-testid="about-open"
        >
          About &amp; engine status
        </Button>
        <Button variant="solid" onClick={() => setHelpOpen(false)} autoFocus>
          Close
        </Button>
      </div>
    </dialog>
  )
}
