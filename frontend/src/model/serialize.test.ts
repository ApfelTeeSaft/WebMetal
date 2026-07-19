import { beforeEach, describe, expect, it } from 'vitest'

import { useProgramStore } from '../asm/programStore'
import { DEFAULT_PROJECT_META, useAppStore } from '../app/store'
import { useGraphStore } from '../editor/graphStore'
import { defaultIsa } from '../isa/isaModel'
import { useIsaStore } from '../isa/isaStore'
import {
  loadProject,
  newProject,
  parseProjectJson,
  projectToJson,
  snapshotProject,
} from './serialize'

/** Build a small but representative project in the live stores. */
function buildSampleProject() {
  const graph = useGraphStore.getState()
  graph.addNode('register', { x: 32, y: 64 })
  graph.addNode('alu', { x: 320, y: 96 })
  graph.addNode('comment', { x: 96, y: 240 })

  const [reg, alu, note] = useGraphStore.getState().nodes
  if (!reg || !alu || !note) throw new Error('setup failed')

  graph.updateNodeData(reg.id, { name: 'ACC', doc: 'accumulator' })
  graph.updateNodeData(reg.id, { params: { width: 16 } })
  graph.updateNodeData(note.id, { params: { text: 'hello' } })
  graph.onConnect({
    source: reg.id,
    sourceHandle: 'out',
    target: alu.id,
    targetHandle: 'a',
  })
  graph.storeViewport({ x: -120.5, y: 42, zoom: 1.25 })

  // Give the ISA real content so the round trip covers it.
  useIsaStore.getState().addInstruction()
  const instrId = useIsaStore.getState().isa.instructions[0]?.id ?? ''
  useIsaStore.getState().updateInstruction(instrId, {
    mnemonic: 'LDI',
    opcode: 1,
    words: 2,
    doc: 'load immediate',
  })
  useIsaStore.getState().addOperand(instrId)
  useIsaStore.getState().addMicroOp(instrId, { op: 'halt' })

  const progId = useProgramStore.getState().programs[0]?.id ?? ''
  useProgramStore.getState().updateSource(progId, 'start: HLT ; demo')
  useProgramStore.getState().renameProgram(progId, 'boot')

  useAppStore.getState().setProjectMeta({
    name: 'Round Trip CPU',
    author: 'Vitest',
    description: 'serialization test',
    createdAt: '2026-07-10T00:00:00.000Z',
  })
}

beforeEach(() => {
  useGraphStore.setState({
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    revision: 0,
  })
  useIsaStore.setState({ isa: defaultIsa(), selectedId: null })
  useProgramStore.getState().resetPrograms()
  useAppStore.setState({ projectMeta: { ...DEFAULT_PROJECT_META } })
})

describe('snapshot -> json -> parse -> load round trip', () => {
  it('is lossless including positions, params, docs, and viewport', () => {
    buildSampleProject()
    const first = snapshotProject()

    const parsed = parseProjectJson(projectToJson(first))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    // Wipe the stores, load the parsed doc, snapshot again.
    useGraphStore.setState({
      nodes: [],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      revision: 0,
    })
    useIsaStore.setState({ isa: defaultIsa(), selectedId: null })
    useProgramStore.getState().resetPrograms()
    useAppStore.setState({ projectMeta: { ...DEFAULT_PROJECT_META } })
    loadProject(parsed.doc)

    expect(snapshotProject()).toEqual(first)
  })

  it('does not serialize selection state', () => {
    buildSampleProject()
    const doc = snapshotProject()
    const json = projectToJson(doc)
    expect(json).not.toContain('"selected"')
  })

  it('bumps the graph revision on load so the canvas re-applies the viewport', () => {
    buildSampleProject()
    const doc = snapshotProject()
    const before = useGraphStore.getState().revision
    loadProject(doc)
    expect(useGraphStore.getState().revision).toBe(before + 1)
    expect(useGraphStore.getState().viewport).toEqual({
      x: -120.5,
      y: 42,
      zoom: 1.25,
    })
  })
})

describe('parseProjectJson error handling', () => {
  it('rejects broken JSON', () => {
    const result = parseProjectJson('{nope')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('JSON')
  })

  it('rejects non-object JSON', () => {
    expect(parseProjectJson('[1,2,3]').ok).toBe(false)
    expect(parseProjectJson('"hi"').ok).toBe(false)
  })

  it('rejects documents without a format version', () => {
    expect(parseProjectJson('{}').ok).toBe(false)
  })

  it('rejects schema violations with a readable message', () => {
    const result = parseProjectJson(
      JSON.stringify({ formatVersion: 1, metadata: {}, graph: { nodes: 5 } }),
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('graph.nodes')
  })

  it('rejects integrity violations (edge to a ghost node)', () => {
    buildSampleProject()
    const doc = snapshotProject()
    if (doc.graph.edges[0]) doc.graph.edges[0].target = 'ghost'
    const result = parseProjectJson(projectToJson(doc))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('inconsistent')
  })
})

describe('newProject', () => {
  it('clears the graph and resets metadata', () => {
    buildSampleProject()
    newProject()
    const graph = useGraphStore.getState()
    expect(graph.nodes).toHaveLength(0)
    expect(graph.edges).toHaveLength(0)
    expect(graph.viewport).toEqual({ x: 0, y: 0, zoom: 1 })
    const meta = useAppStore.getState().projectMeta
    expect(meta.name).toBe('Untitled CPU')
    expect(meta.createdAt).not.toBe('')
    expect(useIsaStore.getState().isa).toEqual(defaultIsa())
    expect(useProgramStore.getState().programs[0]?.name).toBe('main')
  })
})
