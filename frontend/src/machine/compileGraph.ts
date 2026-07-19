import type { WmEdge, WmNode } from '../editor/nodeTypes'
import {
  machineModelSchema,
  type MachineModel,
  type MemoryDecl,
  type RegisterBank,
} from './machineModel'
import { validateGraph, type Diagnostic } from './validateGraph'

export interface CompileResult {
  /** Null when any error-severity diagnostic was produced. */
  model: MachineModel | null
  diagnostics: Diagnostic[]
}

const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/

function intParam(
  node: WmNode,
  key: string,
  min: number,
  max: number,
  fallback: number,
): number {
  const raw = Number(node.data.params[key])
  if (!Number.isInteger(raw)) return fallback
  return Math.min(max, Math.max(min, raw))
}

function parseFlagNames(node: WmNode, diagnostics: Diagnostic[]): string[] {
  const names = String(node.data.params['flags'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  const result: string[] = []
  for (const name of names) {
    if (!NAME_RE.test(name)) {
      diagnostics.push({
        severity: 'error',
        message: `"${node.data.name}": flag name "${name}" is not a valid identifier`,
        nodeId: node.id,
      })
      continue
    }
    if (result.includes(name)) {
      diagnostics.push({
        severity: 'error',
        message: `"${node.data.name}": duplicate flag name "${name}"`,
        nodeId: node.id,
      })
      continue
    }
    result.push(name)
  }
  return result
}

/**
 * Which memory holds the program? The one whose Address input is wired
 * directly from the PC's Address output; with exactly one memory the choice
 * is unambiguous anyway.
 */
function findProgramMemory(
  memories: WmNode[],
  pc: WmNode | undefined,
  edges: WmEdge[],
  diagnostics: Diagnostic[],
): string | null {
  if (memories.length === 1 && memories[0]) return memories[0].data.name
  const fedFromPc = memories.filter((mem) =>
    edges.some(
      (e) =>
        e.source === pc?.id &&
        e.sourceHandle === 'out' &&
        e.target === mem.id &&
        e.targetHandle === 'addr',
    ),
  )
  if (fedFromPc.length === 1 && fedFromPc[0]) return fedFromPc[0].data.name
  diagnostics.push({
    severity: 'error',
    message:
      memories.length === 0
        ? 'the design needs at least one Memory block to hold a program'
        : 'cannot determine the program memory - connect the Program Counter’s Address output to exactly one Memory’s Address input',
  })
  return null
}

export function compileGraph(nodes: WmNode[], edges: WmEdge[]): CompileResult {
  const diagnostics = validateGraph(nodes, edges)

  const semantic = nodes.filter((n) => n.type !== 'comment')
  const ofType = (t: string) => semantic.filter((n) => n.type === t)

  const banks: RegisterBank[] = [
    ...ofType('register').map((node) => ({
      name: node.data.name,
      width: intParam(node, 'width', 1, 32, 8),
      count: 1,
      sourceNodeId: node.id,
    })),
    ...ofType('registerFile').map((node) => ({
      name: node.data.name,
      width: intParam(node, 'width', 1, 32, 8),
      count: intParam(node, 'count', 1, 64, 4),
      sourceNodeId: node.id,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name))

  const memories: MemoryDecl[] = ofType('memory')
    .map((node) => ({
      name: node.data.name,
      size: intParam(node, 'size', 1, 65536, 256),
      width: intParam(node, 'width', 1, 32, 8),
      sourceNodeId: node.id,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  const flagsNode = ofType('flags')[0]
  const flags = flagsNode ? parseFlagNames(flagsNode, diagnostics) : []

  const pcNode = ofType('pc')[0]
  const programMemory = findProgramMemory(
    ofType('memory'),
    pcNode,
    edges,
    diagnostics,
  )

  if (diagnostics.some((d) => d.severity === 'error') || !programMemory) {
    return { model: null, diagnostics }
  }

  const model: MachineModel = {
    modelVersion: 1,
    banks,
    memories,
    flags,
    pc: { width: pcNode ? intParam(pcNode, 'width', 1, 32, 16) : 16 },
    programMemory,
  }

  // The schema is the contract with the C++ engine - never emit outside it.
  const checked = machineModelSchema.safeParse(model)
  if (!checked.success) {
    diagnostics.push({
      severity: 'error',
      message: `internal error: compiled model is invalid (${checked.error.issues[0]?.message ?? 'unknown'})`,
    })
    return { model: null, diagnostics }
  }

  return { model: checked.data, diagnostics }
}
