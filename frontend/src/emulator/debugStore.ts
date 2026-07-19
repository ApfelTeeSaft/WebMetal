import { create } from 'zustand'

import { assemble, type SourceMapEntry } from '../asm/assembler'
import { activeProgramOf, useProgramStore } from '../asm/programStore'
import { setExecLine } from '../asm/editorNav'
import { useGraphStore } from '../editor/graphStore'
import { useIsaStore } from '../isa/isaStore'
import { compileGraph } from '../machine/compileGraph'
import {
  addressToLine,
  batchForFrame,
  lineToAddress,
  pushTrace,
  type SpeedId,
} from './debugUtils'
import type { EmulatorEngine, StateLayout } from './engine'
import { loadWasmEngine } from './wasmLoader'

export type DebugStatus =
  | 'idle' // nothing loaded yet
  | 'unavailable' // wasm engine missing
  | 'paused'
  | 'running'
  | 'halted'
  | 'error'

export interface TraceEntry {
  text: string
}

export interface RegisterSnapshot {
  name: string
  width: number
  values: number[]
}

interface Session {
  engine: EmulatorEngine
  layout: StateLayout
  sourceMap: SourceMapEntry[]
  programId: string
  sourceLines: string[]
}

// Module-level (non-reactive) session handle.
let session: Session | null = null
let rafHandle: number | null = null
let lastFrameTime = 0
let accumulatedMs = 0

export function debugSession(): Session | null {
  return session
}

export interface DebugState {
  status: DebugStatus
  statusDetail: string
  /** Bumped after every state change so views re-read the state buffer. */
  tick: number
  pc: number
  currentLine: number | null
  instructionCount: number
  cycleCount: number
  flags: { name: string; value: boolean }[]
  registers: RegisterSnapshot[]
  trace: TraceEntry[]
  speed: SpeedId
  numberBase: 'hex' | 'dec' | 'bin'
  /** Source-line breakpoints, keyed by program id. */
  breakpointLines: Record<string, number[]>
  memoryName: string | null
  memoryPage: number
  followPc: boolean

  loadIntoEngine: () => Promise<void>
  stepOnce: () => void
  startRun: () => void
  pause: () => void
  reset: () => void
  setSpeed: (speed: SpeedId) => void
  setNumberBase: (base: 'hex' | 'dec' | 'bin') => void
  toggleBreakpointLine: (programId: string, line: number) => void
  setMemoryName: (name: string) => void
  setMemoryPage: (page: number) => void
  setFollowPc: (follow: boolean) => void
  /** Write a memory word while paused (via the state view). */
  writeMemory: (name: string, address: number, value: number) => void
}

function stopRaf() {
  if (rafHandle !== null) {
    cancelAnimationFrame(rafHandle)
    rafHandle = null
  }
}

export const useDebugStore = create<DebugState>()((set, get) => {
  /**
   * Re-read cheap state (registers/flags/counters) from the engine.
   * `running` keeps the run loop alive visually (and suppresses the
   * editor's exec-line highlight while executing at speed).
   */
  function refreshSnapshot(running = false) {
    if (!session) return
    const { engine, layout, sourceMap } = session
    const view = engine.stateView()
    const pc = view[layout.pc] ?? 0
    const halted = ((view[layout.status] ?? 0) & 1) !== 0
    const errored = ((view[layout.status] ?? 0) & 2) !== 0
    const currentLine = addressToLine(sourceMap, pc)
    setExecLine(running ? null : currentLine)

    let status: DebugStatus = running ? 'running' : 'paused'
    let statusDetail = ''
    if (errored) {
      status = 'error'
      statusDetail = engine.lastError()
    } else if (halted) {
      status = 'halted'
    }

    set({
      tick: get().tick + 1,
      pc,
      currentLine,
      instructionCount: view[layout.instructionCount] ?? 0,
      cycleCount: view[layout.cycleCount] ?? 0,
      flags: layout.flags.names.map((name, i) => ({
        name,
        value: (view[layout.flags.offset + i] ?? 0) !== 0,
      })),
      registers: layout.banks.map((bank) => ({
        name: bank.name,
        width: bank.width,
        values: Array.from(
          view.subarray(bank.offset, bank.offset + bank.count),
        ),
      })),
      status,
      statusDetail,
    })
  }

  function traceLineText(pc: number): string {
    if (!session) return ''
    const line = addressToLine(session.sourceMap, pc)
    const text =
      line !== null ? (session.sourceLines[line - 1] ?? '').trim() : '?'
    return `@${pc.toString(16).toUpperCase().padStart(4, '0')}  ${text}`
  }

  function applyBreakpoints() {
    if (!session) return
    session.engine.clearBreakpoints()
    const lines = get().breakpointLines[session.programId] ?? []
    for (const line of lines) {
      const address = lineToAddress(session.sourceMap, line)
      if (address !== null) session.engine.setBreakpoint(address)
    }
  }

  function breakpointAddresses(): Set<number> {
    if (!session) return new Set()
    const lines = get().breakpointLines[session.programId] ?? []
    const addresses = new Set<number>()
    for (const line of lines) {
      const address = lineToAddress(session.sourceMap, line)
      if (address !== null) addresses.add(address)
    }
    return addresses
  }

  function stopRun(reason?: string) {
    stopRaf()
    // Always re-read: the run loop's last batch changed pc/registers.
    refreshSnapshot()
    if (reason) {
      set({ trace: pushTrace(get().trace, { text: reason }) })
    }
  }

  function frame(now: number) {
    rafHandle = null
    const state = get()
    if (state.status !== 'running' || !session) return
    const { engine } = session

    accumulatedMs += now - lastFrameTime
    lastFrameTime = now
    const { batch, consumeMs } = batchForFrame(state.speed, accumulatedMs)
    accumulatedMs -= consumeMs

    if (batch > 0) {
      const executed = engine.run(batch)
      const view = engine.stateView()
      const statusWord = view[session.layout.status] ?? 0
      const pc = view[session.layout.pc] ?? 0
      if ((statusWord & 1) !== 0) {
        stopRun('■ halted')
        return
      }
      if ((statusWord & 2) !== 0) {
        stopRun(`✗ error: ${engine.lastError()}`)
        return
      }
      if (executed > 0 && breakpointAddresses().has(pc)) {
        stopRun(
          `● breakpoint at @${pc.toString(16).toUpperCase().padStart(4, '0')}`,
        )
        return
      }
      // Keep the UI live while running (cheap snapshot each frame).
      refreshSnapshot(true)
    }
    rafHandle = requestAnimationFrame(frame)
  }

  return {
    status: 'idle',
    statusDetail: '',
    tick: 0,
    pc: 0,
    currentLine: null,
    instructionCount: 0,
    cycleCount: 0,
    flags: [],
    registers: [],
    trace: [],
    speed: 'normal',
    numberBase: 'hex',
    breakpointLines: {},
    memoryName: null,
    memoryPage: 0,
    followPc: false,

    loadIntoEngine: async () => {
      stopRaf()
      const result = await loadWasmEngine()
      if (!result.ok) {
        set({ status: 'unavailable', statusDetail: result.reason })
        return
      }
      const engine = result.engine

      const { nodes, edges } = useGraphStore.getState()
      const compiled = compileGraph(nodes, edges)
      if (!compiled.model) {
        const firstError = compiled.diagnostics.find(
          (d) => d.severity === 'error',
        )
        set({
          status: 'idle',
          statusDetail: `design does not compile: ${firstError?.message ?? 'unknown error'}`,
        })
        return
      }
      const isa = useIsaStore.getState().isa
      const program = activeProgramOf(useProgramStore.getState())
      if (!program) {
        set({ status: 'idle', statusDetail: 'no program to assemble' })
        return
      }
      const assembled = assemble(program.source, isa, compiled.model)
      if (!assembled.ok) {
        const firstError = assembled.diagnostics.find(
          (d) => d.severity === 'error',
        )
        set({
          status: 'idle',
          statusDetail: `assembly failed: line ${firstError?.line}: ${firstError?.message ?? ''}`,
        })
        useProgramStore.getState().setResult(program.id, assembled)
        return
      }
      useProgramStore.getState().setResult(program.id, assembled)

      if (
        !engine.loadModel(JSON.stringify(compiled.model)) ||
        !engine.loadIsa(JSON.stringify(isa)) ||
        !engine.loadProgram(JSON.stringify(assembled.segments))
      ) {
        set({
          status: 'idle',
          statusDetail: `engine rejected the project: ${engine.lastError()}`,
        })
        return
      }

      session = {
        engine,
        layout: engine.stateLayout(),
        sourceMap: assembled.sourceMap,
        programId: program.id,
        sourceLines: program.source.split(/\r?\n/),
      }
      applyBreakpoints()
      set({
        trace: pushTrace(get().trace, {
          text: `▶ loaded "${program.name}" (${assembled.segments.reduce((n, s) => n + s.values.length, 0)} words)`,
        }),
        memoryName: session.layout.memories[0]?.name ?? null,
        memoryPage: 0,
        statusDetail: '',
      })
      refreshSnapshot()
    },

    stepOnce: () => {
      if (!session || get().status === 'running') return
      const pcBefore = session.engine.stateView()[session.layout.pc] ?? 0
      const executed = session.engine.step(1)
      if (executed > 0) {
        set({
          trace: pushTrace(get().trace, { text: traceLineText(pcBefore) }),
        })
      }
      refreshSnapshot()
    },

    startRun: () => {
      const state = get()
      if (!session || state.status === 'running') return
      if (state.status === 'halted' || state.status === 'error') return
      set({
        status: 'running',
        trace: pushTrace(state.trace, { text: '▶ running…' }),
      })
      setExecLine(null)
      lastFrameTime = performance.now()
      accumulatedMs = 0
      rafHandle = requestAnimationFrame(frame)
    },

    pause: () => {
      if (get().status !== 'running') return
      stopRun('⏸ paused')
    },

    reset: () => {
      if (!session) return
      stopRaf()
      session.engine.reset()
      set({ trace: pushTrace(get().trace, { text: '↺ reset' }) })
      refreshSnapshot()
    },

    setSpeed: (speed) => set({ speed }),
    setNumberBase: (numberBase) => set({ numberBase }),

    toggleBreakpointLine: (programId, line) => {
      const lines = get().breakpointLines[programId] ?? []
      const next = lines.includes(line)
        ? lines.filter((l) => l !== line)
        : [...lines, line].sort((a, b) => a - b)
      set({
        breakpointLines: { ...get().breakpointLines, [programId]: next },
      })
      if (session && session.programId === programId) applyBreakpoints()
    },

    setMemoryName: (memoryName) => set({ memoryName, memoryPage: 0 }),
    setMemoryPage: (memoryPage) =>
      set({ memoryPage: Math.max(0, memoryPage), followPc: false }),
    setFollowPc: (followPc) => set({ followPc }),

    writeMemory: (name, address, value) => {
      if (!session || get().status === 'running') return
      // Editing is allowed while paused, halted, or errored.
      const memory = session.layout.memories.find((m) => m.name === name)
      if (!memory || address < 0 || address >= memory.size) return
      const mask = memory.width >= 32 ? 0xffffffff : (1 << memory.width) - 1
      const view = session.engine.stateView()
      view[memory.offset + address] = (value & mask) >>> 0
      refreshSnapshot()
    },
  }
})
