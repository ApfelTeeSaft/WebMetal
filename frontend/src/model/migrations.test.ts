import { describe, expect, it } from 'vitest'

import {
  CURRENT_FORMAT_VERSION,
  migrateToCurrent,
  runMigrations,
  type Migration,
} from './migrations'

describe('runMigrations', () => {
  const chain: Record<number, Migration> = {
    1: (doc) => ({ ...doc, formatVersion: 2, addedInV2: true }),
    2: (doc) => ({ ...doc, formatVersion: 3, addedInV3: true }),
  }

  it('passes a document already at the target version through unchanged', () => {
    const doc = { formatVersion: 3, payload: 'x' }
    const result = runMigrations(doc, chain, 3)
    expect(result).toEqual({ ok: true, doc })
  })

  it('applies the full chain in order', () => {
    const result = runMigrations({ formatVersion: 1 }, chain, 3)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.doc).toEqual({
        formatVersion: 3,
        addedInV2: true,
        addedInV3: true,
      })
    }
  })

  it('rejects documents from a newer version', () => {
    const result = runMigrations({ formatVersion: 4 }, chain, 3)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('newer')
  })

  it('rejects gaps in the migration chain', () => {
    const result = runMigrations({ formatVersion: 1 }, { 2: chain[2]! }, 3)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('no migration path')
  })

  it('rejects missing or malformed formatVersion', () => {
    expect(runMigrations({}, chain, 3).ok).toBe(false)
    expect(runMigrations({ formatVersion: '1' }, chain, 3).ok).toBe(false)
    expect(runMigrations({ formatVersion: 0 }, chain, 3).ok).toBe(false)
  })

  it('detects a migration that fails to bump the version', () => {
    const bad: Record<number, Migration> = { 1: (doc) => doc }
    const result = runMigrations({ formatVersion: 1 }, bad, 2)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('misbehaved')
  })
})

describe('migrateToCurrent', () => {
  it('accepts a current-version document', () => {
    const result = migrateToCurrent({ formatVersion: CURRENT_FORMAT_VERSION })
    expect(result.ok).toBe(true)
  })

  it('migrates a v1 document through the whole chain to v3', () => {
    const result = migrateToCurrent({
      formatVersion: 1,
      metadata: { name: 'Old Project' },
      graph: { nodes: [], edges: [] },
      isa: null,
      programs: [],
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.doc['formatVersion']).toBe(CURRENT_FORMAT_VERSION)
    const isa = result.doc['isa'] as { instructions: unknown[] }
    expect(isa).not.toBeNull()
    expect(isa.instructions).toEqual([])
    expect(result.doc['programs']).toEqual([])
    // Untouched fields survive
    expect(result.doc['metadata']).toEqual({ name: 'Old Project' })
  })

  it('migrates a v2 document to v3 with a typed empty program list', () => {
    const result = migrateToCurrent({ formatVersion: 2, programs: [] })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.doc['formatVersion']).toBe(3)
    expect(result.doc['programs']).toEqual([])
  })
})
