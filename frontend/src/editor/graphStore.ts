import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type Viewport,
  type XYPosition,
} from '@xyflow/react'
import { create } from 'zustand'

import { checkpoint } from '../model/history'
import { checkConnection } from './graphRules'
import {
  getNodeTypeDef,
  type WmEdge,
  type WmNode,
  type WmNodeData,
} from './nodeTypes'

/** Next free auto-name for a node type: REG1, REG2, … (import-safe: derived). */
export function nextNodeName(nodes: WmNode[], type: string): string {
  const def = getNodeTypeDef(type)
  const prefix = def?.namePrefix ?? 'NODE'
  let max = 0
  for (const node of nodes) {
    if (node.type !== type) continue
    const match = /^(\D+)(\d+)$/.exec(node.data.name)
    if (match && match[1] === prefix) {
      max = Math.max(max, Number(match[2]))
    }
  }
  return `${prefix}${max + 1}`
}

/**
 * A free name for a duplicate of `name`: numeric suffixes count up
 * (REG2 -> REG3), everything else gets a `_copy` suffix. `used` holds
 * lower-cased taken names.
 */
export function duplicateName(name: string, used: Set<string>): string {
  const numbered = /^(.*?)(\d+)$/.exec(name)
  if (numbered) {
    let n = Number(numbered[2]) + 1
    while (used.has(`${numbered[1]}${n}`.toLowerCase())) n++
    return `${numbered[1]}${n}`
  }
  let candidate = `${name}_copy`
  let n = 2
  while (used.has(candidate.toLowerCase())) candidate = `${name}_copy${n++}`
  return candidate
}

export interface GraphState {
  nodes: WmNode[]
  edges: WmEdge[]
  /** Last known canvas viewport, mirrored from React Flow for serialization. */
  viewport: Viewport
  /**
   * Bumped whenever the graph is replaced wholesale (import, restore, new
   * project) so the canvas knows to re-apply the stored viewport.
   */
  revision: number
  onNodesChange: (changes: NodeChange<WmNode>[]) => void
  onEdgesChange: (changes: EdgeChange<WmEdge>[]) => void
  onConnect: (connection: Connection) => void
  /** Create a node of a registry type at a canvas position (flow coords). */
  addNode: (type: string, position: XYPosition) => void
  /** Shallow-merge a patch into a node's data (name, doc, params). */
  updateNodeData: (id: string, patch: Partial<WmNodeData>) => void
  /** Delete all currently selected nodes and edges. */
  deleteSelection: () => void
  /** Duplicate the selected nodes (plus edges between them), offset. */
  duplicateSelection: () => void
  /** Mirror of React Flow's viewport (called on pan/zoom). */
  storeViewport: (viewport: Viewport) => void
  /** Replace the whole graph (import/restore/new); bumps `revision`. */
  loadGraph: (nodes: WmNode[], edges: WmEdge[], viewport: Viewport) => void
}

export const useGraphStore = create<GraphState>()((set, get) => ({
  nodes: [],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  revision: 0,

  onNodesChange: (changes) => {
    // Deleting via keyboard arrives as remove changes; the paired edge
    // removals coalesce into the same undo step (shared key + time window).
    if (changes.some((c) => c.type === 'remove')) checkpoint('rf:remove')
    set({ nodes: applyNodeChanges(changes, get().nodes) })
  },

  onEdgesChange: (changes) => {
    if (changes.some((c) => c.type === 'remove')) checkpoint('rf:remove')
    set({ edges: applyEdgeChanges(changes, get().edges) })
  },

  onConnect: (connection) => {
    const { nodes, edges } = get()
    const verdict = checkConnection(nodes, edges, connection)
    if (!verdict.ok || !verdict.kind) return
    checkpoint()
    const edge: WmEdge = {
      ...connection,
      id: crypto.randomUUID(),
      type: 'smoothstep',
      className: `edge-${verdict.kind}`,
      data: { kind: verdict.kind },
    }
    set({ edges: addEdge(edge, edges) })
  },

  addNode: (type, position) => {
    const def = getNodeTypeDef(type)
    if (!def) return
    checkpoint()
    const nodes = get().nodes
    const node: WmNode = {
      id: crypto.randomUUID(),
      type: def.type,
      position,
      data: {
        name: nextNodeName(nodes, type),
        doc: '',
        params: { ...def.defaultParams },
      },
      selected: true,
    }
    set({
      // Newly added node becomes the sole selection.
      nodes: [...nodes.map((n) => ({ ...n, selected: false })), node],
    })
  },

  updateNodeData: (id, patch) => {
    // Coalesced per node so a typing burst in the inspector is one undo step.
    checkpoint(`node:${id}`)
    set({
      nodes: get().nodes.map((node) =>
        node.id === id
          ? {
              ...node,
              data: {
                ...node.data,
                ...patch,
                params: { ...node.data.params, ...patch.params },
              },
            }
          : node,
      ),
    })
  },

  deleteSelection: () => {
    const { nodes, edges } = get()
    const goneNodes = new Set(nodes.filter((n) => n.selected).map((n) => n.id))
    if (goneNodes.size === 0 && !edges.some((e) => e.selected)) return
    checkpoint()
    set({
      nodes: nodes.filter((n) => !goneNodes.has(n.id)),
      edges: edges.filter(
        (e) =>
          !e.selected && !goneNodes.has(e.source) && !goneNodes.has(e.target),
      ),
    })
  },

  duplicateSelection: () => {
    const { nodes, edges } = get()
    const selected = nodes.filter((n) => n.selected)
    if (selected.length === 0) return
    checkpoint()

    const used = new Set(nodes.map((n) => n.data.name.toLowerCase()))
    const idMap = new Map<string, string>()
    const copies = selected.map((node) => {
      const id = crypto.randomUUID()
      idMap.set(node.id, id)
      const name = duplicateName(node.data.name, used)
      used.add(name.toLowerCase())
      return {
        ...node,
        id,
        position: { x: node.position.x + 32, y: node.position.y + 32 },
        selected: true,
        data: { ...node.data, name, params: { ...node.data.params } },
      }
    })
    // Wires whose both ends were duplicated come along.
    const copiedEdges = edges
      .filter((e) => idMap.has(e.source) && idMap.has(e.target))
      .map((e) => ({
        ...e,
        id: crypto.randomUUID(),
        source: idMap.get(e.source) ?? e.source,
        target: idMap.get(e.target) ?? e.target,
        selected: false,
      }))

    set({
      nodes: [...nodes.map((n) => ({ ...n, selected: false })), ...copies],
      edges: [...edges, ...copiedEdges],
    })
  },

  storeViewport: (viewport) => set({ viewport }),

  loadGraph: (nodes, edges, viewport) => {
    set({ nodes, edges, viewport, revision: get().revision + 1 })
  },
}))
