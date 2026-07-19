import { DEFAULT_PROJECT_META, useAppStore } from '../app/store'
import { useGraphStore } from '../editor/graphStore'
import type { WmEdge, WmNode } from '../editor/nodeTypes'
import { useProgramStore, type Program } from '../asm/programStore'
import { isaSchema, type IsaDefinition } from '../isa/isaModel'
import { useIsaStore } from '../isa/isaStore'
import { clearHistory } from './history'
import { migrateToCurrent } from './migrations'
import {
  checkProjectIntegrity,
  projectSchema,
  type ProjectDoc,
  type ProjectEdge,
  type ProjectNode,
} from './projectSchema'

const APP_VERSION =
  typeof __APP_VERSION__ === 'undefined' ? '0.0.0' : __APP_VERSION__

/** Snapshot the current stores into a version-CURRENT project document. */
export function snapshotProject(): ProjectDoc {
  const { nodes, edges, viewport } = useGraphStore.getState()
  const { projectMeta } = useAppStore.getState()

  return {
    formatVersion: 3,
    metadata: {
      ...projectMeta,
      generator: { app: 'WebMetal', version: APP_VERSION },
    },
    graph: {
      nodes: nodes.map((n): ProjectNode => ({
        id: n.id,
        type: n.type ?? 'unknown',
        position: { x: n.position.x, y: n.position.y },
        data: {
          name: n.data.name,
          doc: n.data.doc,
          params: { ...n.data.params },
        },
      })),
      edges: edges.map((e): ProjectEdge => ({
        id: e.id,
        source: e.source,
        sourceHandle: e.sourceHandle ?? '',
        target: e.target,
        targetHandle: e.targetHandle ?? '',
        kind: e.data?.kind ?? 'data',
      })),
      viewport: { ...viewport },
    },
    // Deep-copied so later store mutations can't alias the snapshot.
    isa: JSON.parse(
      JSON.stringify(useIsaStore.getState().isa),
    ) as IsaDefinition,
    programs: JSON.parse(
      JSON.stringify(useProgramStore.getState().programs),
    ) as Program[],
  }
}

/** Load a validated document into the stores (replaces current content). */
export function loadProject(doc: ProjectDoc): void {
  const nodes: WmNode[] = doc.graph.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: { ...n.position },
    data: {
      name: n.data.name,
      doc: n.data.doc,
      params: { ...n.data.params },
    },
    selected: false,
  }))
  // Presentation attributes (type/className) are rebuilt, not persisted.
  const edges: WmEdge[] = doc.graph.edges.map((e) => ({
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle,
    target: e.target,
    targetHandle: e.targetHandle,
    type: 'smoothstep',
    className: `edge-${e.kind}`,
    data: { kind: e.kind },
    selected: false,
  }))

  // A wholesale replacement invalidates the edit history.
  clearHistory()
  useGraphStore.getState().loadGraph(nodes, edges, { ...doc.graph.viewport })
  useIsaStore
    .getState()
    .loadIsa(isaSchema.parse(JSON.parse(JSON.stringify(doc.isa))))
  useProgramStore
    .getState()
    .loadPrograms(JSON.parse(JSON.stringify(doc.programs)) as Program[])
  useAppStore.getState().setProjectMeta({
    name: doc.metadata.name,
    author: doc.metadata.author,
    description: doc.metadata.description,
    createdAt: doc.metadata.createdAt,
  })
}

/** Reset to a pristine empty project. */
export function newProject(): void {
  clearHistory()
  useGraphStore.getState().loadGraph([], [], { x: 0, y: 0, zoom: 1 })
  useIsaStore.getState().resetIsa()
  useProgramStore.getState().resetPrograms()
  useAppStore.getState().setProjectMeta({
    ...DEFAULT_PROJECT_META,
    createdAt: new Date().toISOString(),
  })
}

export function projectToJson(doc: ProjectDoc): string {
  return JSON.stringify(doc, null, 2)
}

export type ParseResult =
  { ok: true; doc: ProjectDoc } | { ok: false; error: string }

/** Parse untrusted JSON text: syntax -> migrations -> schema -> integrity. */
export function parseProjectJson(text: string): ParseResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'not valid JSON' }
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, error: 'not a WebMetal project (expected an object)' }
  }

  const migrated = migrateToCurrent(raw as Record<string, unknown>)
  if (!migrated.ok) return migrated

  const result = projectSchema.safeParse(migrated.doc)
  if (!result.success) {
    const details = result.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ')
    return { ok: false, error: `invalid project document - ${details}` }
  }

  const problems = checkProjectIntegrity(result.data)
  if (problems.length > 0) {
    return {
      ok: false,
      error: `project document is inconsistent - ${problems.slice(0, 3).join('; ')}`,
    }
  }

  return { ok: true, doc: result.data }
}
