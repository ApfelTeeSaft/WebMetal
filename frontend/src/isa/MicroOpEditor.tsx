import type { Dst, MicroOp, Src, SrcIndex } from '../machine/microOps'
import { TEMP_COUNT } from '../machine/microOps'
import { Button } from '../ui/Button'
import { ChevronDownIcon, ChevronUpIcon } from '../ui/icons'
import { defaultMicroOp, type MicroOpEditorCtx } from './microOpDefaults'

type Ctx = MicroOpEditorCtx

/** Select that always shows the current value, even if it's not an option. */
function NameSelect({
  value,
  options,
  onChange,
  label,
}: {
  value: string
  options: string[]
  onChange: (value: string) => void
  label: string
}) {
  const all = options.includes(value) ? options : [value, ...options]
  if (all.length === 0 || (all.length === 1 && all[0] === '')) {
    return (
      <input
        type="text"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {all.map((option) => (
        <option key={option} value={option}>
          {option === '' ? '-' : option}
        </option>
      ))}
    </select>
  )
}

function IndexEditor({
  value,
  onChange,
  ctx,
}: {
  value: SrcIndex
  onChange: (value: SrcIndex) => void
  ctx: Ctx
}) {
  return (
    <span className="mo-index">
      <select
        aria-label="Index source"
        value={value.kind}
        onChange={(e) =>
          onChange(
            e.target.value === 'literal'
              ? { kind: 'literal', value: 0 }
              : { kind: 'operand', field: ctx.operandNames[0] ?? '' },
          )
        }
      >
        <option value="literal">#</option>
        <option value="operand">operand</option>
      </select>
      {value.kind === 'literal' ? (
        <input
          type="number"
          aria-label="Register index"
          min={0}
          value={value.value}
          onChange={(e) =>
            onChange({
              kind: 'literal',
              value: Math.max(0, Math.round(Number(e.target.value) || 0)),
            })
          }
        />
      ) : (
        <NameSelect
          label="Index operand"
          value={value.field}
          options={ctx.operandNames}
          onChange={(field) => onChange({ kind: 'operand', field })}
        />
      )}
    </span>
  )
}

const SRC_KINDS: Src['kind'][] = [
  'const',
  'reg',
  'pc',
  'temp',
  'operand',
  'flag',
]

function defaultSrc(kind: Src['kind'], ctx: Ctx): Src {
  switch (kind) {
    case 'const':
      return { kind: 'const', value: 0 }
    case 'reg':
      return {
        kind: 'reg',
        bank: ctx.model?.banks[0]?.name ?? '',
        index: { kind: 'literal', value: 0 },
      }
    case 'pc':
      return { kind: 'pc' }
    case 'temp':
      return { kind: 'temp', index: 0 }
    case 'operand':
      return { kind: 'operand', field: ctx.operandNames[0] ?? '' }
    case 'flag':
      return { kind: 'flag', name: ctx.model?.flags[0] ?? '' }
  }
}

export function SrcEditor({
  label,
  value,
  onChange,
  ctx,
}: {
  label: string
  value: Src
  onChange: (value: Src) => void
  ctx: Ctx
}) {
  return (
    <span className="mo-value">
      <span className="mo-value-label">{label}</span>
      <select
        aria-label={`${label} kind`}
        value={value.kind}
        onChange={(e) =>
          onChange(defaultSrc(e.target.value as Src['kind'], ctx))
        }
      >
        {SRC_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {kind}
          </option>
        ))}
      </select>
      {value.kind === 'const' ? (
        <input
          type="number"
          aria-label={`${label} constant`}
          min={0}
          value={value.value}
          onChange={(e) =>
            onChange({
              kind: 'const',
              value: Math.max(0, Math.round(Number(e.target.value) || 0)),
            })
          }
        />
      ) : null}
      {value.kind === 'reg' ? (
        <>
          <NameSelect
            label={`${label} bank`}
            value={value.bank}
            options={ctx.model?.banks.map((b) => b.name) ?? []}
            onChange={(bank) => onChange({ ...value, bank })}
          />
          <IndexEditor
            value={value.index}
            onChange={(index) => onChange({ ...value, index })}
            ctx={ctx}
          />
        </>
      ) : null}
      {value.kind === 'temp' ? (
        <select
          aria-label={`${label} temp`}
          value={value.index}
          onChange={(e) =>
            onChange({ kind: 'temp', index: Number(e.target.value) })
          }
        >
          {Array.from({ length: TEMP_COUNT }, (_, i) => (
            <option key={i} value={i}>
              T{i}
            </option>
          ))}
        </select>
      ) : null}
      {value.kind === 'operand' ? (
        <NameSelect
          label={`${label} operand`}
          value={value.field}
          options={ctx.operandNames}
          onChange={(field) => onChange({ kind: 'operand', field })}
        />
      ) : null}
      {value.kind === 'flag' ? (
        <NameSelect
          label={`${label} flag`}
          value={value.name}
          options={ctx.model?.flags ?? []}
          onChange={(name) => onChange({ kind: 'flag', name })}
        />
      ) : null}
    </span>
  )
}

const DST_KINDS: Dst['kind'][] = ['reg', 'pc', 'temp']

function defaultDst(kind: Dst['kind'], ctx: Ctx): Dst {
  switch (kind) {
    case 'reg':
      return {
        kind: 'reg',
        bank: ctx.model?.banks[0]?.name ?? '',
        index: { kind: 'literal', value: 0 },
      }
    case 'pc':
      return { kind: 'pc' }
    case 'temp':
      return { kind: 'temp', index: 0 }
  }
}

export function DstEditor({
  label,
  value,
  onChange,
  ctx,
}: {
  label: string
  value: Dst
  onChange: (value: Dst) => void
  ctx: Ctx
}) {
  return (
    <span className="mo-value">
      <span className="mo-value-label">{label}</span>
      <select
        aria-label={`${label} kind`}
        value={value.kind}
        onChange={(e) =>
          onChange(defaultDst(e.target.value as Dst['kind'], ctx))
        }
      >
        {DST_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {kind}
          </option>
        ))}
      </select>
      {value.kind === 'reg' ? (
        <>
          <NameSelect
            label={`${label} bank`}
            value={value.bank}
            options={ctx.model?.banks.map((b) => b.name) ?? []}
            onChange={(bank) => onChange({ ...value, bank })}
          />
          <IndexEditor
            value={value.index}
            onChange={(index) => onChange({ ...value, index })}
            ctx={ctx}
          />
        </>
      ) : null}
      {value.kind === 'temp' ? (
        <select
          aria-label={`${label} temp`}
          value={value.index}
          onChange={(e) =>
            onChange({ kind: 'temp', index: Number(e.target.value) })
          }
        >
          {Array.from({ length: TEMP_COUNT }, (_, i) => (
            <option key={i} value={i}>
              T{i}
            </option>
          ))}
        </select>
      ) : null}
    </span>
  )
}

const OP_KINDS: MicroOp['op'][] = [
  'move',
  'alu',
  'load',
  'store',
  'setFlag',
  'jump',
  'branch',
  'halt',
]

const ALU_FNS = ['add', 'sub', 'and', 'or', 'xor', 'not', 'shl', 'shr'] as const
const UNARY_FNS = new Set(['not', 'shl', 'shr'])

export function MicroOpRow({
  index,
  count,
  op,
  onChange,
  onRemove,
  onMove,
  ctx,
}: {
  index: number
  count: number
  op: MicroOp
  onChange: (op: MicroOp) => void
  onRemove: () => void
  onMove: (delta: -1 | 1) => void
  ctx: Ctx
}) {
  return (
    <div className="mo-row" data-testid="microop-row">
      <span className="mo-step">{index + 1}</span>
      <select
        aria-label="Micro-op type"
        className="mo-op"
        value={op.op}
        onChange={(e) =>
          onChange(defaultMicroOp(e.target.value as MicroOp['op'], ctx))
        }
      >
        {OP_KINDS.map((kind) => (
          <option key={kind} value={kind}>
            {kind}
          </option>
        ))}
      </select>

      <span className="mo-fields">
        {op.op === 'move' ? (
          <>
            <DstEditor
              label="dst"
              value={op.dst}
              onChange={(dst) => onChange({ ...op, dst })}
              ctx={ctx}
            />
            <SrcEditor
              label="src"
              value={op.src}
              onChange={(src) => onChange({ ...op, src })}
              ctx={ctx}
            />
          </>
        ) : null}

        {op.op === 'alu' ? (
          <>
            <select
              aria-label="ALU function"
              value={op.fn}
              onChange={(e) =>
                onChange({
                  ...op,
                  fn: e.target.value as (typeof ALU_FNS)[number],
                })
              }
            >
              {ALU_FNS.map((fn) => (
                <option key={fn} value={fn}>
                  {fn}
                </option>
              ))}
            </select>
            <label className="mo-inline">
              w
              <input
                type="number"
                aria-label="ALU width"
                min={1}
                max={32}
                value={op.width}
                onChange={(e) =>
                  onChange({
                    ...op,
                    width: Math.min(
                      32,
                      Math.max(1, Math.round(Number(e.target.value) || 8)),
                    ),
                  })
                }
              />
            </label>
            <DstEditor
              label="dst"
              value={op.dst}
              onChange={(dst) => onChange({ ...op, dst })}
              ctx={ctx}
            />
            <SrcEditor
              label="a"
              value={op.a}
              onChange={(a) => onChange({ ...op, a })}
              ctx={ctx}
            />
            {!UNARY_FNS.has(op.fn) ? (
              <SrcEditor
                label="b"
                value={op.b ?? { kind: 'const', value: 0 }}
                onChange={(b) => onChange({ ...op, b })}
                ctx={ctx}
              />
            ) : null}
            <label className="mo-inline">
              <input
                type="checkbox"
                checked={op.setFlags}
                onChange={(e) =>
                  onChange({ ...op, setFlags: e.target.checked })
                }
              />
              flags
            </label>
          </>
        ) : null}

        {op.op === 'load' ? (
          <>
            <NameSelect
              label="Memory"
              value={op.memory}
              options={ctx.model?.memories.map((m) => m.name) ?? []}
              onChange={(memory) => onChange({ ...op, memory })}
            />
            <DstEditor
              label="dst"
              value={op.dst}
              onChange={(dst) => onChange({ ...op, dst })}
              ctx={ctx}
            />
            <SrcEditor
              label="addr"
              value={op.addr}
              onChange={(addr) => onChange({ ...op, addr })}
              ctx={ctx}
            />
          </>
        ) : null}

        {op.op === 'store' ? (
          <>
            <NameSelect
              label="Memory"
              value={op.memory}
              options={ctx.model?.memories.map((m) => m.name) ?? []}
              onChange={(memory) => onChange({ ...op, memory })}
            />
            <SrcEditor
              label="addr"
              value={op.addr}
              onChange={(addr) => onChange({ ...op, addr })}
              ctx={ctx}
            />
            <SrcEditor
              label="src"
              value={op.src}
              onChange={(src) => onChange({ ...op, src })}
              ctx={ctx}
            />
          </>
        ) : null}

        {op.op === 'setFlag' ? (
          <>
            <NameSelect
              label="Flag"
              value={op.name}
              options={ctx.model?.flags ?? []}
              onChange={(name) => onChange({ ...op, name })}
            />
            <SrcEditor
              label="src"
              value={op.src}
              onChange={(src) => onChange({ ...op, src })}
              ctx={ctx}
            />
          </>
        ) : null}

        {op.op === 'jump' ? (
          <SrcEditor
            label="target"
            value={op.target}
            onChange={(target) => onChange({ ...op, target })}
            ctx={ctx}
          />
        ) : null}

        {op.op === 'branch' ? (
          <>
            <NameSelect
              label="Flag"
              value={op.flag}
              options={ctx.model?.flags ?? []}
              onChange={(flag) => onChange({ ...op, flag })}
            />
            <select
              aria-label="Branch condition"
              value={op.ifSet ? 'set' : 'clear'}
              onChange={(e) =>
                onChange({ ...op, ifSet: e.target.value === 'set' })
              }
            >
              <option value="set">if set</option>
              <option value="clear">if clear</option>
            </select>
            <SrcEditor
              label="target"
              value={op.target}
              onChange={(target) => onChange({ ...op, target })}
              ctx={ctx}
            />
          </>
        ) : null}

        {op.op === 'halt' ? (
          <span className="mo-halt">stops the machine</span>
        ) : null}
      </span>

      <span className="mo-actions">
        <Button
          variant="icon"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          title="Move up"
          aria-label="Move micro-op up"
        >
          <ChevronUpIcon />
        </Button>
        <Button
          variant="icon"
          onClick={() => onMove(1)}
          disabled={index === count - 1}
          title="Move down"
          aria-label="Move micro-op down"
        >
          <ChevronDownIcon />
        </Button>
        <Button
          variant="icon"
          onClick={onRemove}
          title="Remove micro-op"
          aria-label="Remove micro-op"
        >
          ✕
        </Button>
      </span>
    </div>
  )
}
