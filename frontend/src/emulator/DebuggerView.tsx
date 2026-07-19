import { useEffect, useRef } from 'react'

import { Button } from '../ui/Button'
import './debugger.css'
import { debugSession, useDebugStore, type DebugStatus } from './debugStore'
import { formatValue, SPEED_PRESETS, type SpeedId } from './debugUtils'

/** The Run view: execution controls, registers/flags, memory, and trace. */

const STATUS_LABELS: Record<DebugStatus, string> = {
  idle: 'Not loaded',
  unavailable: 'Engine unavailable',
  paused: 'Paused',
  running: 'Running',
  halted: 'Halted',
  error: 'Error',
}

function Controls() {
  const status = useDebugStore((s) => s.status)
  const statusDetail = useDebugStore((s) => s.statusDetail)
  const speed = useDebugStore((s) => s.speed)
  const instructionCount = useDebugStore((s) => s.instructionCount)
  const cycleCount = useDebugStore((s) => s.cycleCount)
  const store = useDebugStore.getState()

  const canExecute = status === 'paused'
  const running = status === 'running'

  return (
    <div className="dbg-controls">
      <Button
        variant="solid"
        onClick={() => void store.loadIntoEngine()}
        title="Compile the design, assemble the active program, and load both into the engine"
        data-testid="dbg-load"
      >
        {status === 'idle' || status === 'unavailable' ? 'Load' : 'Reload'}
      </Button>
      <Button
        onClick={store.reset}
        disabled={status === 'idle' || status === 'unavailable' || running}
        data-testid="dbg-reset"
      >
        Reset
      </Button>
      <Button
        onClick={store.stepOnce}
        disabled={!canExecute}
        data-testid="dbg-step"
        title="Execute one instruction"
      >
        Step
      </Button>
      {running ? (
        <Button onClick={store.pause} data-testid="dbg-pause">
          Pause
        </Button>
      ) : (
        <Button
          onClick={store.startRun}
          disabled={!canExecute}
          data-testid="dbg-run"
          title="Run until a breakpoint, halt, or pause"
        >
          Run
        </Button>
      )}
      <select
        aria-label="Speed"
        data-testid="dbg-speed"
        value={speed}
        onChange={(e) => store.setSpeed(e.target.value as SpeedId)}
      >
        {SPEED_PRESETS.map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.label}
          </option>
        ))}
      </select>

      <span
        className={`dbg-status dbg-status-${status}`}
        data-testid="dbg-status"
      >
        {STATUS_LABELS[status]}
        {statusDetail ? ` - ${statusDetail}` : ''}
      </span>
      <span className="dbg-counters" data-testid="dbg-counters">
        {instructionCount} instr · {cycleCount} µops
      </span>
    </div>
  )
}

function Registers() {
  const registers = useDebugStore((s) => s.registers)
  const pc = useDebugStore((s) => s.pc)
  const numberBase = useDebugStore((s) => s.numberBase)
  const setNumberBase = useDebugStore((s) => s.setNumberBase)
  const currentLine = useDebugStore((s) => s.currentLine)
  const session = debugSession()

  const currentText =
    currentLine !== null
      ? (session?.sourceLines[currentLine - 1] ?? '').trim()
      : null

  return (
    <section className="dbg-card" data-testid="dbg-registers">
      <header className="dbg-card-head">
        <h3>Registers</h3>
        <div className="dbg-base-toggle" role="group" aria-label="Number base">
          {(['hex', 'dec', 'bin'] as const).map((base) => (
            <button
              key={base}
              type="button"
              className={
                numberBase === base ? 'dbg-base dbg-base-active' : 'dbg-base'
              }
              onClick={() => setNumberBase(base)}
            >
              {base}
            </button>
          ))}
        </div>
      </header>
      <div className="dbg-reg-row">
        <span className="dbg-reg-name">PC</span>
        <span className="dbg-reg-value" data-testid="dbg-pc">
          {formatValue(pc, 16, numberBase)}
        </span>
      </div>
      {registers.map((bank) =>
        bank.values.map((value, i) => (
          <div className="dbg-reg-row" key={`${bank.name}${i}`}>
            <span className="dbg-reg-name">
              {bank.values.length === 1 ? bank.name : `${bank.name}${i}`}
            </span>
            <span className="dbg-reg-value">
              {formatValue(value, bank.width, numberBase)}
            </span>
          </div>
        )),
      )}
      <div className="dbg-current" data-testid="dbg-current">
        {currentText !== null ? (
          <>
            next: <code>{currentText || '(blank line)'}</code>
          </>
        ) : (
          'next: (outside the program)'
        )}
      </div>
    </section>
  )
}

function Flags() {
  const flags = useDebugStore((s) => s.flags)
  return (
    <section className="dbg-card" data-testid="dbg-flags">
      <header className="dbg-card-head">
        <h3>Flags</h3>
      </header>
      <div className="dbg-flag-row">
        {flags.length === 0 ? (
          <span className="dbg-muted">none defined</span>
        ) : (
          flags.map((flag) => (
            <span
              key={flag.name}
              className={flag.value ? 'dbg-flag dbg-flag-set' : 'dbg-flag'}
              data-testid={`dbg-flag-${flag.name}`}
            >
              {flag.name}
            </span>
          ))
        )}
      </div>
    </section>
  )
}

const PAGE_SIZE = 256

function MemoryView() {
  const tick = useDebugStore((s) => s.tick)
  const memoryName = useDebugStore((s) => s.memoryName)
  const memoryPage = useDebugStore((s) => s.memoryPage)
  const followPc = useDebugStore((s) => s.followPc)
  const pc = useDebugStore((s) => s.pc)
  const status = useDebugStore((s) => s.status)
  const store = useDebugStore.getState()
  void tick // reading tick subscribes this component to state changes

  const session = debugSession()
  const memory = session?.layout.memories.find((m) => m.name === memoryName)
  const page = followPc && memory ? Math.floor(pc / PAGE_SIZE) : memoryPage
  const base = page * PAGE_SIZE

  let words: number[] = []
  if (session && memory) {
    const view = session.engine.stateView()
    const start = memory.offset + Math.min(base, memory.size)
    const end = memory.offset + Math.min(base + PAGE_SIZE, memory.size)
    words = Array.from(view.subarray(start, end))
  }
  const digits = memory ? Math.ceil(memory.width / 4) : 2
  const isProgramMemory = memory && session
  const pcInPage = isProgramMemory && pc >= base && pc < base + PAGE_SIZE

  const editable =
    status === 'paused' || status === 'halted' || status === 'error'
  const onCell = (index: number) => {
    if (!memory || !editable) return
    const address = base + index
    const current = words[index] ?? 0
    const raw = window.prompt(
      `${memory.name}[0x${address.toString(16).toUpperCase()}] = 0x${current
        .toString(16)
        .toUpperCase()} - new value (dec or 0x…):`,
    )
    if (raw === null) return
    const value = raw.trim().toLowerCase().startsWith('0x')
      ? Number.parseInt(raw.trim().slice(2), 16)
      : Number.parseInt(raw.trim(), 10)
    if (Number.isFinite(value)) store.writeMemory(memory.name, address, value)
  }

  return (
    <section className="dbg-card dbg-memory" data-testid="dbg-memory">
      <header className="dbg-card-head">
        <h3>Memory</h3>
        <div className="dbg-mem-controls">
          <select
            aria-label="Memory"
            value={memoryName ?? ''}
            onChange={(e) => store.setMemoryName(e.target.value)}
          >
            {(session?.layout.memories ?? []).map((m) => (
              <option key={m.name} value={m.name}>
                {m.name}
              </option>
            ))}
          </select>
          <Button
            variant="icon"
            onClick={() => store.setMemoryPage(page - 1)}
            disabled={page === 0}
            aria-label="Previous page"
          >
            ‹
          </Button>
          <span className="dbg-mem-page">
            @{base.toString(16).toUpperCase().padStart(4, '0')}
          </span>
          <Button
            variant="icon"
            onClick={() => store.setMemoryPage(page + 1)}
            disabled={!memory || base + PAGE_SIZE >= memory.size}
            aria-label="Next page"
          >
            ›
          </Button>
          <label className="dbg-follow">
            <input
              type="checkbox"
              checked={followPc}
              onChange={(e) => store.setFollowPc(e.target.checked)}
            />
            follow PC
          </label>
        </div>
      </header>
      {memory ? (
        <div className="dbg-mem-grid" data-testid="dbg-mem-grid">
          {Array.from({ length: Math.ceil(words.length / 16) }, (_, row) => (
            <div className="dbg-mem-row" key={row}>
              <span className="dbg-mem-addr">
                {(base + row * 16).toString(16).toUpperCase().padStart(4, '0')}
              </span>
              {words.slice(row * 16, row * 16 + 16).map((value, col) => {
                const index = row * 16 + col
                const isPc = pcInPage && base + index === pc
                return (
                  <button
                    key={col}
                    type="button"
                    className={
                      isPc ? 'dbg-mem-cell dbg-mem-pc' : 'dbg-mem-cell'
                    }
                    onClick={() => onCell(index)}
                    title={editable ? 'Click to edit' : undefined}
                  >
                    {value.toString(16).toUpperCase().padStart(digits, '0')}
                  </button>
                )
              })}
              <span className="dbg-mem-ascii">
                {words
                  .slice(row * 16, row * 16 + 16)
                  .map((v) =>
                    v >= 32 && v < 127 ? String.fromCharCode(v) : '·',
                  )
                  .join('')}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="dbg-muted">Load a program to inspect memory.</p>
      )}
    </section>
  )
}

function Trace() {
  const trace = useDebugStore((s) => s.trace)
  const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [trace])

  return (
    <section className="dbg-card dbg-trace" data-testid="dbg-trace">
      <header className="dbg-card-head">
        <h3>Trace</h3>
      </header>
      <div className="dbg-trace-list">
        {trace.length === 0 ? (
          <span className="dbg-muted">
            Step or run to see executed instructions here.
          </span>
        ) : (
          trace.map((entry, i) => <div key={i}>{entry.text}</div>)
        )}
        <div ref={endRef} />
      </div>
    </section>
  )
}

export function DebuggerView() {
  const status = useDebugStore((s) => s.status)
  const statusDetail = useDebugStore((s) => s.statusDetail)
  return (
    <div className="dbg-view" data-testid="debugger-view">
      <Controls />
      {status === 'unavailable' ? (
        <p className="dbg-unavailable">
          The emulator engine is not available:{' '}
          {useDebugStore.getState().statusDetail}
        </p>
      ) : null}
      {status === 'idle' && !statusDetail ? (
        <p className="dbg-idle-hint" data-testid="dbg-idle-hint">
          Nothing is loaded yet - press <strong>Load</strong> to compile the
          design, assemble the active program, and start debugging (or use the
          toolbar <strong>Run</strong> button from anywhere).
        </p>
      ) : null}
      <div className="dbg-grid">
        <div className="dbg-col-left">
          <Registers />
          <Flags />
        </div>
        <div className="dbg-col-right">
          <MemoryView />
          <Trace />
        </div>
      </div>
    </div>
  )
}
