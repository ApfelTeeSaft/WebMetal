import type { MachineModel } from '../machine/machineModel'
import { Button } from '../ui/Button'
import {
  MAX_INSTRUCTION_WORDS,
  MAX_OPERANDS,
  type Instruction,
} from './isaModel'
import { useIsaStore } from './isaStore'
import { defaultMicroOp } from './microOpDefaults'
import { MicroOpRow } from './MicroOpEditor'

/** Detail editor for one instruction: identity, operands, docs, behavior. */
export function InstructionEditor({
  instruction,
  model,
}: {
  instruction: Instruction
  model: MachineModel | null
}) {
  const updateInstruction = useIsaStore((s) => s.updateInstruction)
  const removeInstruction = useIsaStore((s) => s.removeInstruction)
  const addOperand = useIsaStore((s) => s.addOperand)
  const updateOperand = useIsaStore((s) => s.updateOperand)
  const removeOperand = useIsaStore((s) => s.removeOperand)
  const addMicroOp = useIsaStore((s) => s.addMicroOp)
  const updateMicroOp = useIsaStore((s) => s.updateMicroOp)
  const removeMicroOp = useIsaStore((s) => s.removeMicroOp)
  const moveMicroOp = useIsaStore((s) => s.moveMicroOp)

  const id = instruction.id
  const ctx = { model, operandNames: instruction.operands.map((o) => o.name) }
  const patch = (p: Partial<Omit<Instruction, 'id'>>) =>
    updateInstruction(id, p)

  const toggleFlag = (flag: string) => {
    const has = instruction.flagsAffected.includes(flag)
    patch({
      flagsAffected: has
        ? instruction.flagsAffected.filter((f) => f !== flag)
        : [...instruction.flagsAffected, flag],
    })
  }

  return (
    <div className="instr-editor" data-testid="instruction-editor">
      <div className="instr-row">
        <label className="isa-field">
          <span>Mnemonic</span>
          <input
            type="text"
            data-testid="instr-mnemonic"
            value={instruction.mnemonic}
            onChange={(e) => patch({ mnemonic: e.target.value })}
          />
        </label>
        <label className="isa-field">
          <span>Opcode</span>
          <input
            type="number"
            data-testid="instr-opcode"
            min={0}
            value={instruction.opcode}
            onChange={(e) =>
              patch({
                opcode: Math.max(0, Math.round(Number(e.target.value) || 0)),
              })
            }
          />
        </label>
        <span className="instr-hex">
          0x{instruction.opcode.toString(16).toUpperCase().padStart(2, '0')}
        </span>
        <label className="isa-field">
          <span>Words</span>
          <input
            type="number"
            data-testid="instr-words"
            min={1}
            max={MAX_INSTRUCTION_WORDS}
            value={instruction.words}
            onChange={(e) =>
              patch({
                words: Math.min(
                  MAX_INSTRUCTION_WORDS,
                  Math.max(1, Math.round(Number(e.target.value) || 1)),
                ),
              })
            }
          />
        </label>
      </div>

      <label className="isa-field">
        <span>Documentation</span>
        <textarea
          rows={2}
          value={instruction.doc}
          placeholder="What does this instruction do?"
          onChange={(e) => patch({ doc: e.target.value })}
        />
      </label>

      <div className="isa-field">
        <span>Flags affected (documentation)</span>
        {model && model.flags.length > 0 ? (
          <div className="instr-flags">
            {model.flags.map((flag) => (
              <label key={flag} className="mo-inline">
                <input
                  type="checkbox"
                  checked={instruction.flagsAffected.includes(flag)}
                  onChange={() => toggleFlag(flag)}
                />
                {flag}
              </label>
            ))}
          </div>
        ) : (
          <p className="isa-hint">The design defines no flags yet.</p>
        )}
      </div>

      <section className="instr-section">
        <header className="instr-section-head">
          <h3>Operands</h3>
          <Button
            onClick={() => addOperand(id)}
            disabled={instruction.operands.length >= MAX_OPERANDS}
            data-testid="add-operand"
          >
            Add operand
          </Button>
        </header>
        {instruction.operands.length === 0 ? (
          <p className="isa-hint">
            No operands - this instruction stands alone.
          </p>
        ) : (
          instruction.operands.map((operand, i) => (
            <div className="operand-row" key={i} data-testid="operand-row">
              <input
                type="text"
                aria-label="Operand name"
                className="operand-name"
                value={operand.name}
                onChange={(e) => updateOperand(id, i, { name: e.target.value })}
              />
              <select
                aria-label="Operand kind"
                value={operand.kind}
                onChange={(e) =>
                  updateOperand(id, i, {
                    kind: e.target.value as typeof operand.kind,
                  })
                }
              >
                <option value="register">register</option>
                <option value="immediate">immediate (#n)</option>
                <option value="address">address</option>
              </select>
              {operand.kind === 'register' ? (
                <select
                  aria-label="Operand bank"
                  value={operand.bank ?? ''}
                  onChange={(e) =>
                    updateOperand(id, i, { bank: e.target.value })
                  }
                >
                  <option value="">- bank -</option>
                  {(model?.banks ?? []).map((bank) => (
                    <option key={bank.name} value={bank.name}>
                      {bank.name}
                    </option>
                  ))}
                </select>
              ) : null}
              <label className="mo-inline">
                word
                <input
                  type="number"
                  aria-label="Field word"
                  min={0}
                  max={MAX_INSTRUCTION_WORDS - 1}
                  value={operand.field.word}
                  onChange={(e) =>
                    updateOperand(id, i, {
                      field: {
                        ...operand.field,
                        word: Math.max(
                          0,
                          Math.round(Number(e.target.value) || 0),
                        ),
                      },
                    })
                  }
                />
              </label>
              <label className="mo-inline">
                offset
                <input
                  type="number"
                  aria-label="Field offset"
                  min={0}
                  max={31}
                  value={operand.field.offset}
                  onChange={(e) =>
                    updateOperand(id, i, {
                      field: {
                        ...operand.field,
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
                  aria-label="Field width"
                  min={1}
                  max={32}
                  value={operand.field.width}
                  onChange={(e) =>
                    updateOperand(id, i, {
                      field: {
                        ...operand.field,
                        width: Math.min(
                          32,
                          Math.max(1, Math.round(Number(e.target.value) || 1)),
                        ),
                      },
                    })
                  }
                />
              </label>
              <Button
                variant="icon"
                onClick={() => removeOperand(id, i)}
                title="Remove operand"
                aria-label="Remove operand"
              >
                ✕
              </Button>
            </div>
          ))
        )}
      </section>

      <section className="instr-section">
        <header className="instr-section-head">
          <h3>Behavior (micro-ops)</h3>
          <Button
            onClick={() => addMicroOp(id, defaultMicroOp('move', ctx))}
            data-testid="add-microop"
          >
            Add micro-op
          </Button>
        </header>
        {instruction.microOps.length === 0 ? (
          <p className="isa-hint">
            No micro-ops yet - the instruction executes as a no-op. Build its
            behavior as a sequence of steps.
          </p>
        ) : (
          instruction.microOps.map((op, i) => (
            <MicroOpRow
              key={i}
              index={i}
              count={instruction.microOps.length}
              op={op}
              ctx={ctx}
              onChange={(next) => updateMicroOp(id, i, next)}
              onRemove={() => removeMicroOp(id, i)}
              onMove={(delta) => moveMicroOp(id, i, delta)}
            />
          ))
        )}
      </section>

      <Button
        className="instr-delete"
        onClick={() => removeInstruction(id)}
        data-testid="delete-instruction"
      >
        Delete instruction
      </Button>
    </div>
  )
}
