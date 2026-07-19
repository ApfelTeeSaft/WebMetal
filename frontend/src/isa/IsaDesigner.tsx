import { useMemo } from 'react'

import { useGraphStore } from '../editor/graphStore'
import { compileGraph } from '../machine/compileGraph'
import { Button } from '../ui/Button'
import './isa.css'
import { InstructionEditor } from './InstructionEditor'
import { useIsaStore } from './isaStore'
import { validateIsa } from './validateIsa'

/**
 * The Instruction Set view: instruction list + ISA settings on the left,
 * the selected instruction's editor on the right, and a problems strip
 * combining machine-model and ISA diagnostics at the bottom.
 */
export function IsaDesigner() {
  const nodes = useGraphStore((s) => s.nodes)
  const edges = useGraphStore((s) => s.edges)
  const isa = useIsaStore((s) => s.isa)
  const selectedId = useIsaStore((s) => s.selectedId)
  const select = useIsaStore((s) => s.select)
  const setIsaMeta = useIsaStore((s) => s.setIsaMeta)
  const addInstruction = useIsaStore((s) => s.addInstruction)

  const compiled = useMemo(() => compileGraph(nodes, edges), [nodes, edges])
  const isaDiagnostics = useMemo(
    () => validateIsa(isa, compiled.model),
    [isa, compiled.model],
  )

  const selected = isa.instructions.find((i) => i.id === selectedId) ?? null
  const modelErrors = compiled.diagnostics.filter(
    (d) => d.severity === 'error',
  ).length
  const problems = [
    ...compiled.diagnostics.map((d) => ({ ...d, source: 'design' as const })),
    ...isaDiagnostics.map((d) => ({ ...d, source: 'isa' as const })),
  ].sort((a, b) =>
    a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1,
  )

  return (
    <div className="isa-designer" data-testid="isa-designer">
      <div className="isa-main">
        <aside className="isa-list">
          <div className="isa-meta">
            <label className="isa-field">
              <span>ISA description</span>
              <input
                type="text"
                value={isa.description}
                placeholder="e.g. TINY-8 instruction set"
                onChange={(e) => setIsaMeta({ description: e.target.value })}
              />
            </label>
            <div className="isa-opcode-field">
              <span className="isa-field-caption">
                Opcode field (word 0 of every instruction)
              </span>
              <label className="mo-inline">
                offset
                <input
                  type="number"
                  aria-label="Opcode offset"
                  min={0}
                  max={31}
                  value={isa.opcodeField.offset}
                  onChange={(e) =>
                    setIsaMeta({
                      opcodeField: {
                        ...isa.opcodeField,
                        offset: Math.max(
                          0,
                          Math.round(Number(e.target.value) || 0),
                        ),
                      },
                    })
                  }
                />
              </label>
              <label className="mo-inline">
                bits
                <input
                  type="number"
                  aria-label="Opcode width"
                  min={1}
                  max={32}
                  value={isa.opcodeField.width}
                  onChange={(e) =>
                    setIsaMeta({
                      opcodeField: {
                        ...isa.opcodeField,
                        width: Math.min(
                          32,
                          Math.max(1, Math.round(Number(e.target.value) || 1)),
                        ),
                      },
                    })
                  }
                />
              </label>
            </div>
          </div>

          <div className="isa-instr-list" data-testid="instruction-list">
            {isa.instructions.map((instr) => (
              <button
                key={instr.id}
                type="button"
                className={
                  instr.id === selectedId
                    ? 'isa-instr-item isa-instr-item-active'
                    : 'isa-instr-item'
                }
                onClick={() => select(instr.id)}
              >
                <span className="isa-instr-mnemonic">{instr.mnemonic}</span>
                <span className="isa-instr-meta">
                  0x
                  {instr.opcode
                    .toString(16)
                    .toUpperCase()
                    .padStart(2, '0')} · {instr.words}w ·{' '}
                  {instr.operands.length} op
                </span>
              </button>
            ))}
            {isa.instructions.length === 0 ? (
              <p className="isa-hint">
                No instructions yet. Add your first one to start defining the
                assembly language for this CPU.
              </p>
            ) : null}
          </div>

          <Button
            variant="solid"
            onClick={addInstruction}
            data-testid="add-instruction"
          >
            Add instruction
          </Button>
        </aside>

        <div className="isa-detail">
          {selected ? (
            <InstructionEditor instruction={selected} model={compiled.model} />
          ) : (
            <div className="isa-empty">
              <p>
                Select an instruction on the left - or add one - to edit its
                encoding, operands, and behavior.
              </p>
              <p className="isa-hint">
                {compiled.model
                  ? `Machine model ready: ${compiled.model.banks.length} bank(s), ${compiled.model.memories.length} memory(ies), ${compiled.model.flags.length} flag(s).`
                  : `The architecture design has ${modelErrors} error(s) - behavior editors will offer component pickers once the design compiles.`}
              </p>
            </div>
          )}
        </div>
      </div>

      <section className="isa-problems" data-testid="isa-problems">
        <h3>
          Problems{' '}
          <span className="isa-problems-count">
            {problems.length === 0 ? 'none' : problems.length}
          </span>
        </h3>
        <ul>
          {problems.map((problem, i) => (
            <li key={i} className={`problem problem-${problem.severity}`}>
              <span className="problem-source">[{problem.source}]</span>{' '}
              {problem.message}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
