import { describe, expect, it } from 'vitest'

import { defaultIsa } from '../isa/isaModel'
import {
  checkProjectIntegrity,
  projectSchema,
  type ProjectDoc,
} from './projectSchema'

function validDoc(): ProjectDoc {
  return {
    formatVersion: 3,
    metadata: {
      name: 'Test CPU',
      author: 'Tester',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      generator: { app: 'WebMetal', version: '0.4.0' },
    },
    graph: {
      nodes: [
        {
          id: 'n1',
          type: 'register',
          position: { x: 16, y: 32 },
          data: { name: 'REG1', doc: '', params: { width: 8 } },
        },
        {
          id: 'n2',
          type: 'alu',
          position: { x: 240, y: 32 },
          data: { name: 'ALU1', doc: 'main alu', params: { width: 8 } },
        },
      ],
      edges: [
        {
          id: 'e1',
          source: 'n1',
          sourceHandle: 'out',
          target: 'n2',
          targetHandle: 'a',
          kind: 'data',
        },
      ],
      viewport: { x: 0, y: 0, zoom: 1 },
    },
    isa: defaultIsa(),
    programs: [{ id: 'p1', name: 'main', source: 'HLT' }],
  }
}

describe('projectSchema', () => {
  it('accepts a valid document', () => {
    expect(projectSchema.safeParse(validDoc()).success).toBe(true)
  })

  it('rejects a wrong formatVersion', () => {
    const doc = { ...validDoc(), formatVersion: 4 }
    expect(projectSchema.safeParse(doc).success).toBe(false)
  })

  it('rejects an invalid edge kind', () => {
    const doc = validDoc()
    // @ts-expect-error deliberately corrupting the document
    doc.graph.edges[0].kind = 'power'
    expect(projectSchema.safeParse(doc).success).toBe(false)
  })

  it('rejects non-finite positions', () => {
    const doc = validDoc()
    if (doc.graph.nodes[0]) doc.graph.nodes[0].position.x = Infinity
    expect(projectSchema.safeParse(doc).success).toBe(false)
  })

  it('fills defaults for optional fields', () => {
    const parsed = projectSchema.parse({
      formatVersion: 3,
      metadata: {},
      graph: { nodes: [], edges: [] },
    })
    expect(parsed.metadata.name).toBe('Untitled CPU')
    expect(parsed.graph.viewport).toEqual({ x: 0, y: 0, zoom: 1 })
    expect(parsed.isa).toEqual(defaultIsa())
    expect(parsed.programs).toEqual([])
  })
})

describe('checkProjectIntegrity', () => {
  it('passes a sound document', () => {
    expect(checkProjectIntegrity(validDoc())).toEqual([])
  })

  it('flags unknown block types', () => {
    const doc = validDoc()
    if (doc.graph.nodes[0]) doc.graph.nodes[0].type = 'quantumizer'
    expect(checkProjectIntegrity(doc).join()).toContain('unknown block type')
  })

  it('flags edges to missing nodes', () => {
    const doc = validDoc()
    if (doc.graph.edges[0]) doc.graph.edges[0].target = 'ghost'
    expect(checkProjectIntegrity(doc).join()).toContain('missing node')
  })

  it('flags edges to missing ports and wrong directions', () => {
    const doc = validDoc()
    if (doc.graph.edges[0]) doc.graph.edges[0].targetHandle = 'result' // an out port
    expect(checkProjectIntegrity(doc).join()).toContain('missing port')
  })

  it('flags kind mismatches between edge and ports', () => {
    const doc = validDoc()
    if (doc.graph.edges[0]) doc.graph.edges[0].kind = 'control'
    expect(checkProjectIntegrity(doc).join()).toContain('does not match')
  })

  it('flags duplicate node ids', () => {
    const doc = validDoc()
    const first = doc.graph.nodes[0]
    if (first) doc.graph.nodes.push({ ...first })
    expect(checkProjectIntegrity(doc).join()).toContain('duplicate node ids')
  })
})
