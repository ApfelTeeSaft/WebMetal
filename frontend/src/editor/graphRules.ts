import type { Connection } from '@xyflow/react'

import {
  getNodeTypeDef,
  type PortKind,
  type WmEdge,
  type WmNode,
} from './nodeTypes'

export interface ConnectionVerdict {
  ok: boolean
  /** Human-readable reason when not ok (surfaced later in diagnostics). */
  reason?: string
  /** The wire kind when ok. */
  kind?: PortKind
}

/** Look up the port definition behind one end of a connection. */
function findPort(
  nodes: WmNode[],
  nodeId: string | null,
  handleId: string | null,
) {
  const node = nodes.find((n) => n.id === nodeId)
  const def = getNodeTypeDef(node?.type)
  return def?.ports.find((p) => p.id === handleId)
}

export function checkConnection(
  nodes: WmNode[],
  edges: WmEdge[],
  conn: Connection,
): ConnectionVerdict {
  if (!conn.source || !conn.target) return { ok: false, reason: 'incomplete' }
  if (conn.source === conn.target) {
    return { ok: false, reason: 'a block cannot connect to itself' }
  }

  const from = findPort(nodes, conn.source, conn.sourceHandle)
  const to = findPort(nodes, conn.target, conn.targetHandle)
  if (!from || !to) return { ok: false, reason: 'unknown port' }

  if (from.kind !== to.kind) {
    return {
      ok: false,
      reason: `cannot wire a ${from.kind} port to a ${to.kind} port`,
    }
  }

  const duplicate = edges.some(
    (e) =>
      e.source === conn.source &&
      e.target === conn.target &&
      e.sourceHandle === conn.sourceHandle &&
      e.targetHandle === conn.targetHandle,
  )
  if (duplicate) return { ok: false, reason: 'wire already exists' }

  return { ok: true, kind: from.kind }
}
