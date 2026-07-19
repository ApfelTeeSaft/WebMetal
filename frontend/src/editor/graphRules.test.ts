import { describe, expect, it } from 'vitest'

import { checkConnection } from './graphRules'
import type { WmEdge, WmNode } from './nodeTypes'

function node(id: string, type: string): WmNode {
  return {
    id,
    type,
    position: { x: 0, y: 0 },
    data: { name: id, doc: '', params: {} },
  }
}

const nodes: WmNode[] = [
  node('r1', 'register'),
  node('r2', 'register'),
  node('alu1', 'alu'),
  node('ctl1', 'control'),
]

const conn = (
  source: string,
  sourceHandle: string,
  target: string,
  targetHandle: string,
) => ({ source, sourceHandle, target, targetHandle })

describe('checkConnection', () => {
  it('accepts data -> data', () => {
    const verdict = checkConnection(nodes, [], conn('r1', 'out', 'alu1', 'a'))
    expect(verdict).toEqual({ ok: true, kind: 'data' })
  })

  it('accepts control -> control', () => {
    const verdict = checkConnection(
      nodes,
      [],
      conn('ctl1', 'signals', 'r1', 'load'),
    )
    expect(verdict).toEqual({ ok: true, kind: 'control' })
  })

  it('rejects data -> control and control -> data', () => {
    expect(checkConnection(nodes, [], conn('r1', 'out', 'r2', 'load')).ok).toBe(
      false,
    )
    expect(
      checkConnection(nodes, [], conn('ctl1', 'signals', 'alu1', 'a')).ok,
    ).toBe(false)
  })

  it('rejects self-connections', () => {
    expect(checkConnection(nodes, [], conn('r1', 'out', 'r1', 'in')).ok).toBe(
      false,
    )
  })

  it('rejects unknown ports and nodes', () => {
    expect(checkConnection(nodes, [], conn('r1', 'nope', 'r2', 'in')).ok).toBe(
      false,
    )
    expect(
      checkConnection(nodes, [], conn('ghost', 'out', 'r2', 'in')).ok,
    ).toBe(false)
  })

  it('rejects exact duplicate wires but allows fan-out', () => {
    const existing: WmEdge[] = [
      {
        id: 'e1',
        source: 'r1',
        sourceHandle: 'out',
        target: 'alu1',
        targetHandle: 'a',
        data: { kind: 'data' },
      },
    ]
    expect(
      checkConnection(nodes, existing, conn('r1', 'out', 'alu1', 'a')).ok,
    ).toBe(false)
    // Same source port to a different input is fine (bus fan-out).
    expect(
      checkConnection(nodes, existing, conn('r1', 'out', 'alu1', 'b')).ok,
    ).toBe(true)
  })
})
