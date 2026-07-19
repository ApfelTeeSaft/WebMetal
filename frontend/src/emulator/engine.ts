/** Parsed result of the engine's stateLayout() JSON. */
export interface StateLayout {
  pc: number
  status: number
  instructionCount: number
  cycleCount: number
  flags: { offset: number; names: string[] }
  banks: { name: string; offset: number; count: number; width: number }[]
  memories: { name: string; offset: number; size: number; width: number }[]
  total: number
}

export interface EmulatorEngine {
  /** Engine identity, e.g. "webmetal-engine 0.2.0". */
  version(): string
  /** Load a machine model (JSON from compileGraph). False + lastError on failure. */
  loadModel(modelJson: string): boolean
  /** Load the ISA definition (JSON.stringify of the project's isa). */
  loadIsa(isaJson: string): boolean
  /** Load assembled segments (JSON.stringify of AssembleResult.segments). */
  loadProgram(segmentsJson: string): boolean
  lastError(): string
  /** Reset machine state and re-apply the loaded program. */
  reset(): void
  /** Execute up to n instructions, ignoring breakpoints. */
  step(n: number): number
  /** Execute until breakpoint/halt/error or maxSteps instructions. */
  run(maxSteps: number): number
  setBreakpoint(address: number): void
  clearBreakpoint(address: number): void
  clearBreakpoints(): void
  halted(): boolean
  errored(): boolean
  modelLoaded(): boolean
  pc(): number
  /** Buffer layout for interpreting stateView() (parse of stateLayout()). */
  stateLayout(): StateLayout
  /**
   * Zero-copy view of the engine's state buffer. The view is INVALID after
   * any call that may grow the wasm heap (loadModel/loadIsa/loadProgram) -
   * always re-fetch after those calls instead of caching it.
   */
  stateView(): Uint32Array
  /** Release the underlying C++ object. The engine is unusable afterwards. */
  dispose(): void
}

export type EngineLoadResult =
  { ok: true; engine: EmulatorEngine } | { ok: false; reason: string }
