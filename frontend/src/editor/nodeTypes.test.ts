import { describe, expect, it } from 'vitest'

import {
  CATEGORY_COLORS,
  CATEGORY_ORDER,
  NODE_TYPE_DEFS,
  portsOf,
} from './nodeTypes'

describe('node type registry', () => {
  it('has unique type ids', () => {
    const ids = NODE_TYPE_DEFS.map((d) => d.type)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has unique port ids within each type', () => {
    for (const def of NODE_TYPE_DEFS) {
      const ids = def.ports.map((p) => p.id)
      expect(new Set(ids).size, def.type).toBe(ids.length)
    }
  })

  it('gives every category used by a def a color and an order slot', () => {
    for (const def of NODE_TYPE_DEFS) {
      expect(CATEGORY_COLORS[def.category], def.type).toBeTruthy()
      expect(CATEGORY_ORDER).toContain(def.category)
    }
  })

  it('provides default params for every declared field', () => {
    for (const def of NODE_TYPE_DEFS) {
      for (const field of def.fields) {
        expect(
          def.defaultParams[field.key],
          `${def.type}.${field.key}`,
        ).toBeDefined()
      }
    }
  })

  it('covers the block set', () => {
    const ids = NODE_TYPE_DEFS.map((d) => d.type)
    for (const required of [
      'register',
      'registerFile',
      'alu',
      'memory',
      'pc',
      'flags',
      'decoder',
      'control',
      'constant',
      'comment',
    ]) {
      expect(ids).toContain(required)
    }
  })

  it('splits ports by direction', () => {
    const alu = NODE_TYPE_DEFS.find((d) => d.type === 'alu')
    expect(alu).toBeDefined()
    if (!alu) return
    expect(portsOf(alu, 'in').map((p) => p.id)).toEqual(['a', 'b', 'op'])
    expect(portsOf(alu, 'out').map((p) => p.id)).toEqual(['result', 'flags'])
  })
})
