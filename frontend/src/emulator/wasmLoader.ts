import type { EmulatorEngine, EngineLoadResult, StateLayout } from './engine'

/** The embind class instance surface (mirrors wasm/src/bindings.cpp). */
interface WasmEngineObject {
  version(): string
  loadModel(json: string): boolean
  loadIsa(json: string): boolean
  loadProgram(json: string): boolean
  lastError(): string
  reset(): void
  step(n: number): number
  run(maxSteps: number): number
  setBreakpoint(address: number): void
  clearBreakpoint(address: number): void
  clearBreakpoints(): void
  hasBreakpoint(address: number): boolean
  halted(): boolean
  errored(): boolean
  modelLoaded(): boolean
  pc(): number
  stateLayout(): string
  stateBufferPtr(): number
  stateBufferLen(): number
  execSequence(microOpsJson: string, operandsJson: string): string
  delete(): void
}

interface WebMetalModule {
  Engine: new () => WasmEngineObject
  HEAPU32: Uint32Array
}

function wrap(module: WebMetalModule, raw: WasmEngineObject): EmulatorEngine {
  return {
    version: () => raw.version(),
    loadModel: (json) => raw.loadModel(json),
    loadIsa: (json) => raw.loadIsa(json),
    loadProgram: (json) => raw.loadProgram(json),
    lastError: () => raw.lastError(),
    reset: () => raw.reset(),
    step: (n) => raw.step(n),
    run: (maxSteps) => raw.run(maxSteps),
    setBreakpoint: (address) => raw.setBreakpoint(address),
    clearBreakpoint: (address) => raw.clearBreakpoint(address),
    clearBreakpoints: () => raw.clearBreakpoints(),
    halted: () => raw.halted(),
    errored: () => raw.errored(),
    modelLoaded: () => raw.modelLoaded(),
    pc: () => raw.pc(),
    stateLayout: () => JSON.parse(raw.stateLayout()) as StateLayout,
    stateView: () => {
      // Rebuilt on every call: heap growth replaces the underlying buffer.
      const ptr = raw.stateBufferPtr()
      return new Uint32Array(module.HEAPU32.buffer, ptr, raw.stateBufferLen())
    },
    dispose: () => raw.delete(),
  }
}

let cached: Promise<EngineLoadResult> | null = null

/**
 * Load the wasm module (once) and create the singleton engine.
 * Never throws - failures come back as { ok: false, reason }.
 */
export function loadWasmEngine(): Promise<EngineLoadResult> {
  cached ??= (async (): Promise<EngineLoadResult> => {
    try {
      const base = import.meta.env.BASE_URL ?? '/'
      const moduleUrl = new URL(
        `${base}wasm/webmetal-engine.mjs`,
        window.location.href,
      ).href
      // Probe first so a missing artifact yields a clean message instead of
      // an import error with a confusing stack. SPA-style servers answer
      // missing files with 200 + index.html, so check the content type too.
      const probe = await fetch(moduleUrl, { method: 'HEAD' })
      const contentType = probe.headers.get('content-type') ?? ''
      if (!probe.ok || contentType.includes('text/html')) {
        return {
          ok: false,
          reason:
            'engine not built - run scripts/build-wasm.sh',
        }
      }
      const factory = (
        (await import(/* @vite-ignore */ moduleUrl)) as {
          default: (options?: object) => Promise<WebMetalModule>
        }
      ).default
      const module = await factory()
      const engine = wrap(module, new module.Engine())
      return { ok: true, engine }
    } catch (error) {
      return {
        ok: false,
        reason: `failed to load engine: ${error instanceof Error ? error.message : String(error)}`,
      }
    }
  })()
  return cached
}

/** Test hook: forget the cached load (not used in production code). */
export function resetWasmLoaderForTests(): void {
  cached = null
}
