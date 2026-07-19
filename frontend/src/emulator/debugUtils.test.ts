import { describe, expect, it } from 'vitest'

import type { SourceMapEntry } from '../asm/assembler'
import {
  addressToLine,
  batchForFrame,
  formatValue,
  lineToAddress,
  pushTrace,
} from './debugUtils'

const sourceMap: SourceMapEntry[] = [
  { address: 0, line: 2, words: 2 },
  { address: 2, line: 3, words: 2 },
  { address: 6, line: 5, words: 1 },
]

describe('lineToAddress / addressToLine', () => {
  it('maps lines with statements to their address', () => {
    expect(lineToAddress(sourceMap, 2)).toBe(0)
    expect(lineToAddress(sourceMap, 5)).toBe(6)
    expect(lineToAddress(sourceMap, 4)).toBeNull() // comment/blank line
  })

  it('maps addresses inside multi-word instructions to the line', () => {
    expect(addressToLine(sourceMap, 0)).toBe(2)
    expect(addressToLine(sourceMap, 1)).toBe(2) // second word of the LDI
    expect(addressToLine(sourceMap, 2)).toBe(3)
    expect(addressToLine(sourceMap, 4)).toBeNull() // gap
    expect(addressToLine(sourceMap, 6)).toBe(5)
    expect(addressToLine(sourceMap, 7)).toBeNull() // past the program
  })
})

describe('batchForFrame', () => {
  it('uses fixed batches for per-frame speeds', () => {
    expect(batchForFrame('fast', 16)).toEqual({ batch: 10_000, consumeMs: 16 })
    expect(batchForFrame('turbo', 3)).toEqual({ batch: 200_000, consumeMs: 3 })
  })

  it('rations rate-based speeds by accumulated time', () => {
    // slow = 2 instr/s -> 500ms per instruction
    expect(batchForFrame('slow', 400).batch).toBe(0)
    expect(batchForFrame('slow', 600)).toEqual({ batch: 1, consumeMs: 500 })
    expect(batchForFrame('slow', 1600).batch).toBe(3)
    // normal = 60/s -> one per ~16.7ms
    expect(batchForFrame('normal', 17).batch).toBe(1)
  })
})

describe('pushTrace', () => {
  it('appends and trims to the limit', () => {
    let trace: { text: string }[] = []
    for (let i = 0; i < 205; i++) {
      trace = pushTrace(trace, { text: String(i) })
    }
    expect(trace).toHaveLength(200)
    expect(trace[0]?.text).toBe('5')
    expect(trace[199]?.text).toBe('204')
  })
})

describe('formatValue', () => {
  it('formats hex, dec, and bin with width-appropriate padding', () => {
    expect(formatValue(255, 8, 'hex')).toBe('0xFF')
    expect(formatValue(5, 16, 'hex')).toBe('0x0005')
    expect(formatValue(255, 8, 'dec')).toBe('255')
    expect(formatValue(5, 4, 'bin')).toBe('0b0101')
  })
})
