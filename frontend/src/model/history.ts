import { create } from 'zustand'

import { useGraphStore } from '../editor/graphStore'
import type { WmEdge, WmNode } from '../editor/nodeTypes'
import type { IsaDefinition } from '../isa/isaModel'
import { useIsaStore } from '../isa/isaStore'

interface Snapshot {
  nodes: WmNode[]
  edges: WmEdge[]
  isa: IsaDefinition
}

export const HISTORY_LIMIT = 100
const COALESCE_MS = 1000

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

function capture(): Snapshot {
  const { nodes, edges } = useGraphStore.getState()
  return {
    nodes: clone(nodes),
    edges: clone(edges),
    isa: clone(useIsaStore.getState().isa),
  }
}

function restore(snapshot: Snapshot): void {
  const graph = useGraphStore.getState()
  // Keep the current camera - undo should never yank the viewport around.
  graph.loadGraph(clone(snapshot.nodes), clone(snapshot.edges), graph.viewport)
  useIsaStore.getState().loadIsa(clone(snapshot.isa))
}

// Coalescing bookkeeping (not reactive state).
let lastKey: string | null = null
let lastTime = 0

interface HistoryState {
  past: Snapshot[]
  future: Snapshot[]
  checkpoint: (key?: string) => void
  undo: () => void
  redo: () => void
  /** Drop all history (project load/new/import). */
  clear: () => void
}

export const useHistoryStore = create<HistoryState>()((set, get) => ({
  past: [],
  future: [],

  checkpoint: (key) => {
    const now = Date.now()
    if (key !== undefined && key === lastKey && now - lastTime < COALESCE_MS) {
      lastTime = now
      return
    }
    lastKey = key ?? null
    lastTime = now
    set({
      past: [...get().past.slice(-(HISTORY_LIMIT - 1)), capture()],
      future: [],
    })
  },

  undo: () => {
    const { past, future } = get()
    const previous = past[past.length - 1]
    if (!previous) return
    const current = capture()
    restore(previous)
    set({ past: past.slice(0, -1), future: [...future, current] })
    lastKey = null
  },

  redo: () => {
    const { past, future } = get()
    const next = future[future.length - 1]
    if (!next) return
    const current = capture()
    restore(next)
    set({ past: [...past, current], future: future.slice(0, -1) })
    lastKey = null
  },

  clear: () => {
    lastKey = null
    set({ past: [], future: [] })
  },
}))

/** Convenience for non-React callers (store actions). */
export function checkpoint(key?: string): void {
  useHistoryStore.getState().checkpoint(key)
}

export function clearHistory(): void {
  useHistoryStore.getState().clear()
}
