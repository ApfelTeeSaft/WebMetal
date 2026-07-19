import type { Edge, Node } from '@xyflow/react'

/** Wires carry either bus data or control signals; the kinds never mix. */
export type PortKind = 'data' | 'control'

export interface PortDef {
  /** Handle id, unique within the node type. */
  id: string
  label: string
  kind: PortKind
  direction: 'in' | 'out'
}

export type NodeCategory =
  'storage' | 'compute' | 'memory' | 'control' | 'annotation'

/** Toolbox grouping / legend order. */
export const CATEGORY_ORDER: NodeCategory[] = [
  'storage',
  'compute',
  'memory',
  'control',
  'annotation',
]

export const CATEGORY_LABELS: Record<NodeCategory, string> = {
  storage: 'Storage',
  compute: 'Compute',
  memory: 'Memory',
  control: 'Control',
  annotation: 'Notes',
}

/** Scratch-inspired category palette (shared with editor.css and minimap). */
export const CATEGORY_COLORS: Record<NodeCategory, string> = {
  storage: '#4c97ff',
  compute: '#59c059',
  memory: '#ff8c1a',
  control: '#9966ff',
  annotation: '#e6b800',
}

/** Editable property, rendered as a form field by the inspector. */
export interface FieldDef {
  key: string
  label: string
  kind: 'number' | 'text' | 'textarea'
  min?: number
  max?: number
  help?: string
}

/** Data stored on every graph node. */
export interface WmNodeData extends Record<string, unknown> {
  /** User-facing instance name, e.g. "REG1". */
  name: string
  /** Free-form documentation shown in the inspector. */
  doc: string
  /** Type-specific parameters, keyed by FieldDef.key. */
  params: Record<string, string | number>
}

export type WmNode = Node<WmNodeData>
export type WmEdgeData = { kind: PortKind }
export type WmEdge = Edge<WmEdgeData>

export interface NodeTypeDef {
  /** Registry key; also the React Flow node `type` and the JSON type id. */
  type: string
  label: string
  category: NodeCategory
  description: string
  /** Prefix for auto-generated instance names (REG1, REG2, …). */
  namePrefix: string
  ports: PortDef[]
  fields: FieldDef[]
  defaultParams: Record<string, string | number>
  /** One-line parameter summary shown on the node body. */
  summary?: (params: Record<string, string | number>) => string
}

// Width caps at 32: the v1 execution model computes with 32-bit arithmetic
// (see docs/execution-model.md §2).
const width = (def = 8): FieldDef => ({
  key: 'width',
  label: 'Width (bits)',
  kind: 'number',
  min: 1,
  max: 32,
  help: `Bus width in bits (default ${def})`,
})

export const NODE_TYPE_DEFS: NodeTypeDef[] = [
  {
    type: 'register',
    label: 'Register',
    category: 'storage',
    description: 'A single storage cell that latches its input on Load.',
    namePrefix: 'REG',
    ports: [
      { id: 'in', label: 'Data in', kind: 'data', direction: 'in' },
      { id: 'load', label: 'Load', kind: 'control', direction: 'in' },
      { id: 'out', label: 'Data out', kind: 'data', direction: 'out' },
    ],
    fields: [width()],
    defaultParams: { width: 8 },
    summary: (p) => `${p.width}-bit`,
  },
  {
    type: 'registerFile',
    label: 'Register File',
    category: 'storage',
    description: 'A bank of general-purpose registers with two read ports.',
    namePrefix: 'RF',
    ports: [
      { id: 'wdata', label: 'Write data', kind: 'data', direction: 'in' },
      { id: 'wen', label: 'Write enable', kind: 'control', direction: 'in' },
      { id: 'sel', label: 'Select', kind: 'control', direction: 'in' },
      { id: 'ra', label: 'Read A', kind: 'data', direction: 'out' },
      { id: 'rb', label: 'Read B', kind: 'data', direction: 'out' },
    ],
    fields: [
      {
        key: 'count',
        label: 'Registers',
        kind: 'number',
        min: 1,
        max: 64,
        help: 'Number of registers in the file',
      },
      width(),
    ],
    defaultParams: { count: 4, width: 8 },
    summary: (p) => `${p.count} × ${p.width}-bit`,
  },
  {
    type: 'pc',
    label: 'Program Counter',
    category: 'storage',
    description:
      'Holds the address of the next instruction; increments or loads a branch target.',
    namePrefix: 'PC',
    ports: [
      { id: 'next', label: 'Next addr', kind: 'data', direction: 'in' },
      { id: 'load', label: 'Load', kind: 'control', direction: 'in' },
      { id: 'inc', label: 'Increment', kind: 'control', direction: 'in' },
      { id: 'out', label: 'Address', kind: 'data', direction: 'out' },
    ],
    fields: [width(16)],
    defaultParams: { width: 16 },
    summary: (p) => `${p.width}-bit`,
  },
  {
    type: 'flags',
    label: 'Flags',
    category: 'storage',
    description:
      'Status flags (e.g. Zero, Negative, Carry) latched from the ALU.',
    namePrefix: 'FLAGS',
    ports: [
      { id: 'in', label: 'Update', kind: 'data', direction: 'in' },
      { id: 'latch', label: 'Latch', kind: 'control', direction: 'in' },
      { id: 'out', label: 'Flags', kind: 'data', direction: 'out' },
    ],
    fields: [
      {
        key: 'flags',
        label: 'Flag names',
        kind: 'text',
        help: 'Comma-separated, e.g. Z,N,C',
      },
    ],
    defaultParams: { flags: 'Z,N,C' },
    summary: (p) => String(p.flags),
  },
  {
    type: 'alu',
    label: 'ALU',
    category: 'compute',
    description:
      'Arithmetic/logic unit: combines inputs A and B under a selected operation.',
    namePrefix: 'ALU',
    ports: [
      { id: 'a', label: 'A', kind: 'data', direction: 'in' },
      { id: 'b', label: 'B', kind: 'data', direction: 'in' },
      { id: 'op', label: 'Op select', kind: 'control', direction: 'in' },
      { id: 'result', label: 'Result', kind: 'data', direction: 'out' },
      { id: 'flags', label: 'Flags', kind: 'data', direction: 'out' },
    ],
    fields: [width()],
    defaultParams: { width: 8 },
    summary: (p) => `${p.width}-bit`,
  },
  {
    type: 'constant',
    label: 'Constant',
    category: 'compute',
    description: 'A fixed value driven onto a bus.',
    namePrefix: 'CONST',
    ports: [{ id: 'out', label: 'Value', kind: 'data', direction: 'out' }],
    fields: [{ key: 'value', label: 'Value', kind: 'number', min: 0 }, width()],
    defaultParams: { value: 0, width: 8 },
    summary: (p) => `${p.value} (${p.width}-bit)`,
  },
  {
    type: 'memory',
    label: 'Memory',
    category: 'memory',
    description: 'Addressable storage for program and data.',
    namePrefix: 'MEM',
    ports: [
      { id: 'addr', label: 'Address', kind: 'data', direction: 'in' },
      { id: 'din', label: 'Data in', kind: 'data', direction: 'in' },
      { id: 'write', label: 'Write', kind: 'control', direction: 'in' },
      { id: 'read', label: 'Read', kind: 'control', direction: 'in' },
      { id: 'dout', label: 'Data out', kind: 'data', direction: 'out' },
    ],
    fields: [
      {
        key: 'size',
        label: 'Size (words)',
        kind: 'number',
        min: 16,
        max: 65536,
      },
      width(),
    ],
    defaultParams: { size: 256, width: 8 },
    summary: (p) => `${p.size} × ${p.width}-bit`,
  },
  {
    type: 'decoder',
    label: 'Instruction Decoder',
    category: 'control',
    description:
      'Splits a fetched instruction into opcode, operands, and control lines.',
    namePrefix: 'DEC',
    ports: [
      { id: 'instr', label: 'Instruction', kind: 'data', direction: 'in' },
      { id: 'ctl', label: 'Controls', kind: 'control', direction: 'out' },
      { id: 'imm', label: 'Immediate', kind: 'data', direction: 'out' },
    ],
    fields: [],
    defaultParams: {},
  },
  {
    type: 'control',
    label: 'Control Unit',
    category: 'control',
    description:
      'Orchestrates the datapath: turns decoded instructions and flags into control signals.',
    namePrefix: 'CTL',
    ports: [
      { id: 'decoded', label: 'Decoded', kind: 'control', direction: 'in' },
      { id: 'flags', label: 'Flags', kind: 'data', direction: 'in' },
      { id: 'signals', label: 'Signals', kind: 'control', direction: 'out' },
    ],
    fields: [],
    defaultParams: {},
  },
  {
    type: 'comment',
    label: 'Comment',
    category: 'annotation',
    description: 'A sticky note for documenting the design. Has no wires.',
    namePrefix: 'NOTE',
    ports: [],
    fields: [{ key: 'text', label: 'Text', kind: 'textarea' }],
    defaultParams: { text: 'Double-click to edit…' },
  },
]

export const NODE_TYPES_BY_ID: ReadonlyMap<string, NodeTypeDef> = new Map(
  NODE_TYPE_DEFS.map((def) => [def.type, def]),
)

export function getNodeTypeDef(
  type: string | undefined,
): NodeTypeDef | undefined {
  return type ? NODE_TYPES_BY_ID.get(type) : undefined
}

export function portsOf(def: NodeTypeDef, direction: 'in' | 'out'): PortDef[] {
  return def.ports.filter((p) => p.direction === direction)
}
