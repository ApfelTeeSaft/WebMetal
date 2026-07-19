import { useMemo } from 'react'

import { useAppStore } from '../app/store'
import { useGraphStore } from '../editor/graphStore'
import { useIsaStore } from '../isa/isaStore'
import { compileGraph } from '../machine/compileGraph'
import { Button } from '../ui/Button'
import './asm.css'
import { assemble } from './assembler'
import { AsmEditor } from './AsmEditor'
import { activeProgramOf, useProgramStore } from './programStore'

/**
 * Content of the bottom panel's tabs: the Assembly tab (program bar +
 * CodeMirror editor) and the Output tab (assemble results / error list).
 */

function ProgramBar({ onAssemble }: { onAssemble: () => void }) {
  const programs = useProgramStore((s) => s.programs)
  const active = useProgramStore(activeProgramOf)
  const setActive = useProgramStore((s) => s.setActive)
  const addProgram = useProgramStore((s) => s.addProgram)
  const renameProgram = useProgramStore((s) => s.renameProgram)
  const removeProgram = useProgramStore((s) => s.removeProgram)

  const onRename = () => {
    if (!active) return
    const name = window.prompt('Program name:', active.name)
    if (name) renameProgram(active.id, name)
  }

  const onRemove = () => {
    if (!active) return
    if (window.confirm(`Delete program "${active.name}"?`)) {
      removeProgram(active.id)
    }
  }

  return (
    <div className="asm-program-bar">
      <select
        aria-label="Program"
        data-testid="program-select"
        value={active?.id ?? ''}
        onChange={(e) => setActive(e.target.value)}
      >
        {programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <Button
        variant="icon"
        onClick={addProgram}
        title="New program"
        aria-label="New program"
        data-testid="program-add"
      >
        +
      </Button>
      <Button
        variant="icon"
        onClick={onRename}
        disabled={!active}
        title="Rename program"
        aria-label="Rename program"
        data-testid="program-rename"
      >
        ✎
      </Button>
      <Button
        variant="icon"
        onClick={onRemove}
        disabled={!active}
        title="Delete program"
        aria-label="Delete program"
        data-testid="program-delete"
      >
        ✕
      </Button>
      <span className="asm-bar-spacer" />
      <Button
        variant="solid"
        onClick={onAssemble}
        disabled={!active}
        data-testid="assemble-button"
      >
        Assemble
      </Button>
    </div>
  )
}

export function AssemblyTab({ onAssembled }: { onAssembled: () => void }) {
  const nodes = useGraphStore((s) => s.nodes)
  const edges = useGraphStore((s) => s.edges)
  const isa = useIsaStore((s) => s.isa)
  const active = useProgramStore(activeProgramOf)
  const setResult = useProgramStore((s) => s.setResult)
  const theme = useAppStore((s) => s.theme)

  const compiled = useMemo(() => compileGraph(nodes, edges), [nodes, edges])

  const onAssemble = () => {
    if (!active) return
    if (!compiled.model) {
      window.alert(
        'The architecture design does not compile - fix the design errors first (see the Instruction Set view).',
      )
      return
    }
    setResult(active.id, assemble(active.source, isa, compiled.model))
    onAssembled()
  }

  return (
    <div className="asm-tab">
      <ProgramBar onAssemble={onAssemble} />
      {active ? (
        <AsmEditor
          programId={active.id}
          source={active.source}
          isa={isa}
          model={compiled.model}
          dark={theme === 'dark'}
        />
      ) : (
        <div className="asm-empty">
          <p>No programs in this project - add one with “+”.</p>
        </div>
      )}
    </div>
  )
}

export function OutputTab({
  onNavigate,
}: {
  /** Jump to a source line (switches back to the Assembly tab first). */
  onNavigate: (line: number) => void
}) {
  const entry = useProgramStore((s) => s.result)
  const programs = useProgramStore((s) => s.programs)

  if (!entry) {
    return (
      <div className="asm-empty">
        <p>Nothing assembled yet - press Assemble in the Assembly tab.</p>
      </div>
    )
  }

  const program = programs.find((p) => p.id === entry.programId)
  const { result } = entry
  const errors = result.diagnostics.filter((d) => d.severity === 'error')
  const warnings = result.diagnostics.filter((d) => d.severity === 'warning')
  const totalWords = result.segments.reduce(
    (sum, s) => sum + s.values.length,
    0,
  )
  const hex = (v: number) => v.toString(16).toUpperCase().padStart(2, '0')

  return (
    <div className="asm-output" data-testid="asm-output">
      <p
        className={
          result.ok ? 'asm-status asm-status-ok' : 'asm-status asm-status-err'
        }
      >
        {result.ok
          ? `✓ "${program?.name ?? '?'}" assembled: ${totalWords} word(s) in ${result.segments.length} segment(s).`
          : `✗ "${program?.name ?? '?'}" failed to assemble: ${errors.length} error(s).`}
      </p>

      {result.diagnostics.length > 0 ? (
        <ul className="asm-diags">
          {[...errors, ...warnings].map((d, i) => (
            <li key={i}>
              <button
                type="button"
                className={`asm-diag asm-diag-${d.severity}`}
                onClick={() => onNavigate(d.line)}
                title="Jump to line"
              >
                <span className="asm-diag-pos">
                  {d.line}:{d.column}
                </span>{' '}
                {d.message}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {result.ok && result.segments.length > 0 ? (
        <div className="asm-dump">
          {result.segments.map((segment) => (
            <div key={segment.address} className="asm-segment">
              <span className="asm-seg-addr">
                @{segment.address.toString(16).toUpperCase().padStart(4, '0')}
              </span>
              <span className="asm-seg-bytes">
                {segment.values.map((v, i) => (
                  <span key={i} className="asm-byte">
                    {hex(v)}
                  </span>
                ))}
              </span>
            </div>
          ))}
          {Object.keys(result.labels).length > 0 ? (
            <p className="asm-labels">
              labels:{' '}
              {Object.entries(result.labels)
                .map(
                  ([name, addr]) =>
                    `${name}=0x${addr.toString(16).toUpperCase()}`,
                )
                .join('  ')}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
