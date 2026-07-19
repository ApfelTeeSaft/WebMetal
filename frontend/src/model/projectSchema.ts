import { z } from 'zod'

import { getNodeTypeDef } from '../editor/nodeTypes'
import { defaultIsa, isaSchema } from '../isa/isaModel'

export const positionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
})

export const projectNodeSchema = z.object({
  id: z.string().min(1),
  /** Node-type registry key. */
  type: z.string().min(1),
  position: positionSchema,
  data: z.object({
    name: z.string(),
    doc: z.string().default(''),
    params: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  }),
})

export const projectEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  sourceHandle: z.string().min(1),
  target: z.string().min(1),
  targetHandle: z.string().min(1),
  kind: z.enum(['data', 'control']),
})

export const viewportSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().positive().finite(),
})

export const metadataSchema = z.object({
  name: z.string().default('Untitled CPU'),
  author: z.string().default(''),
  description: z.string().default(''),
  createdAt: z.string().default(''),
  /** Written on export for debugging; never used for logic. */
  generator: z
    .object({ app: z.string(), version: z.string() })
    .default({ app: 'WebMetal', version: '0' }),
})

export const programSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  source: z.string().default(''),
})

export const projectSchema = z.object({
  formatVersion: z.literal(3),
  metadata: metadataSchema,
  graph: z.object({
    nodes: z.array(projectNodeSchema).default([]),
    edges: z.array(projectEdgeSchema).default([]),
    viewport: viewportSchema.default({ x: 0, y: 0, zoom: 1 }),
  }),
  /** The instruction set definition (since formatVersion 2). */
  isa: isaSchema.default(defaultIsa),
  /** Named assembly programs (since formatVersion 3). */
  programs: z.array(programSchema).default([]),
})

export type ProjectDoc = z.infer<typeof projectSchema>
export type ProjectNode = z.infer<typeof projectNodeSchema>
export type ProjectEdge = z.infer<typeof projectEdgeSchema>

/**
 * Cross-field integrity checks that Zod's per-field validation can't express.
 * Returns human-readable problems; empty array = sound document.
 */
export function checkProjectIntegrity(doc: ProjectDoc): string[] {
  const problems: string[] = []
  const nodeById = new Map(doc.graph.nodes.map((n) => [n.id, n]))

  if (nodeById.size !== doc.graph.nodes.length) {
    problems.push('duplicate node ids')
  }

  for (const node of doc.graph.nodes) {
    if (!getNodeTypeDef(node.type)) {
      problems.push(
        `node "${node.data.name}": unknown block type "${node.type}"`,
      )
    }
  }

  const edgeIds = new Set<string>()
  for (const edge of doc.graph.edges) {
    if (edgeIds.has(edge.id)) problems.push(`duplicate edge id "${edge.id}"`)
    edgeIds.add(edge.id)

    const source = nodeById.get(edge.source)
    const target = nodeById.get(edge.target)
    if (!source || !target) {
      problems.push(`edge "${edge.id}" references a missing node`)
      continue
    }
    const sourcePort = getNodeTypeDef(source.type)?.ports.find(
      (p) => p.id === edge.sourceHandle && p.direction === 'out',
    )
    const targetPort = getNodeTypeDef(target.type)?.ports.find(
      (p) => p.id === edge.targetHandle && p.direction === 'in',
    )
    if (!sourcePort || !targetPort) {
      problems.push(`edge "${edge.id}" references a missing port`)
      continue
    }
    if (sourcePort.kind !== edge.kind || targetPort.kind !== edge.kind) {
      problems.push(
        `edge "${edge.id}" kind "${edge.kind}" does not match its ports`,
      )
    }
  }

  return problems
}
