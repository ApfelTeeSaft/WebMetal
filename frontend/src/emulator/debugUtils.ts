import type { SourceMapEntry } from '../asm/assembler'

/** Address of the statement on a source line, or null when nothing maps. */
export function lineToAddress(
  sourceMap: SourceMapEntry[],
  line: number,
): number | null {
  for (const entry of sourceMap) {
    if (entry.line === line) return entry.address
  }
  return null
}

/** Source line whose statement covers `address`, or null. */
export function addressToLine(
  sourceMap: SourceMapEntry[],
  address: number,
): number | null {
  for (const entry of sourceMap) {
    if (address >= entry.address && address < entry.address + entry.words) {
      return entry.line
    }
  }
  return null
}

/** Execution speed presets: instructions per animation frame (~60fps). */
export const SPEED_PRESETS = [
  { id: 'slow', label: 'Slow (2/s)', perFrame: 0, perSecond: 2 },
  { id: 'normal', label: 'Normal (60/s)', perFrame: 1, perSecond: 60 },
  { id: 'fast', label: 'Fast (10k/frame)', perFrame: 10_000, perSecond: 0 },
  { id: 'turbo', label: 'Turbo (200k/frame)', perFrame: 200_000, perSecond: 0 },
] as const

export type SpeedId = (typeof SPEED_PRESETS)[number]['id']

/**
 * How many instructions to execute this frame for a rate-based speed,
 * given the time accumulator (ms since instructions last ran).
 */
export function batchForFrame(
  speed: SpeedId,
  accumulatedMs: number,
): { batch: number; consumeMs: number } {
  const preset = SPEED_PRESETS.find((p) => p.id === speed)
  if (!preset) return { batch: 0, consumeMs: 0 }
  if (preset.perFrame > 0) {
    return { batch: preset.perFrame, consumeMs: accumulatedMs }
  }
  const msPerInstruction = 1000 / preset.perSecond
  const batch = Math.floor(accumulatedMs / msPerInstruction)
  return { batch, consumeMs: batch * msPerInstruction }
}

/** Append to a bounded trace (newest last). */
export function pushTrace<T>(trace: T[], entry: T, limit = 200): T[] {
  const next = [...trace, entry]
  return next.length > limit ? next.slice(next.length - limit) : next
}

export function formatValue(
  value: number,
  width: number,
  base: 'hex' | 'dec' | 'bin',
): string {
  if (base === 'dec') return String(value)
  if (base === 'bin') return '0b' + value.toString(2).padStart(width, '0')
  return (
    '0x' +
    value
      .toString(16)
      .toUpperCase()
      .padStart(Math.ceil(width / 4), '0')
  )
}
