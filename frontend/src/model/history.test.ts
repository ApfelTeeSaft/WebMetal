import { beforeEach, describe, expect, it } from 'vitest'

import { duplicateName, useGraphStore } from '../editor/graphStore'
import { useIsaStore } from '../isa/isaStore'
import { HISTORY_LIMIT, useHistoryStore } from './history'

const graph = () => useGraphStore.getState()
const isa = () => useIsaStore.getState()
const history = () => useHistoryStore.getState()

beforeEach(() => {
  graph().loadGraph([], [], { x: 0, y: 0, zoom: 1 })
  isa().resetIsa()
  history().clear()
})

describe('undo/redo history', () => {
  it('undoes and redoes a node addition', () => {
    graph().addNode('register', { x: 10, y: 10 })
    expect(graph().nodes).toHaveLength(1)
    expect(useHistoryStore.getState().past).toHaveLength(1)

    history().undo()
    expect(graph().nodes).toHaveLength(0)

    history().redo()
    expect(graph().nodes).toHaveLength(1)
    expect(graph().nodes[0]?.data.name).toBe('REG1')
  })

  it('covers ISA edits in the same timeline', () => {
    isa().addInstruction()
    graph().addNode('memory', { x: 0, y: 0 })
    expect(isa().isa.instructions).toHaveLength(1)

    history().undo() // removes the node
    expect(graph().nodes).toHaveLength(0)
    expect(isa().isa.instructions).toHaveLength(1)

    history().undo() // removes the instruction
    expect(isa().isa.instructions).toHaveLength(0)

    history().redo()
    expect(isa().isa.instructions).toHaveLength(1)
  })

  it('coalesces same-key checkpoints (typing bursts)', () => {
    graph().addNode('register', { x: 0, y: 0 })
    const id = graph().nodes[0]?.id ?? ''
    // Simulates keystrokes: one updateNodeData per character.
    graph().updateNodeData(id, { name: 'A' })
    graph().updateNodeData(id, { name: 'AC' })
    graph().updateNodeData(id, { name: 'ACC' })
    expect(graph().nodes[0]?.data.name).toBe('ACC')
    // addNode + one coalesced rename entry.
    expect(useHistoryStore.getState().past).toHaveLength(2)

    history().undo()
    expect(graph().nodes[0]?.data.name).toBe('REG1')
  })

  it('a new edit clears the redo stack', () => {
    graph().addNode('register', { x: 0, y: 0 })
    history().undo()
    expect(useHistoryStore.getState().future).toHaveLength(1)
    graph().addNode('memory', { x: 0, y: 0 })
    expect(useHistoryStore.getState().future).toHaveLength(0)
  })

  it('caps the history depth', () => {
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) {
      history().checkpoint()
    }
    expect(useHistoryStore.getState().past).toHaveLength(HISTORY_LIMIT)
  })

  it('undo with empty history is a no-op', () => {
    graph().addNode('register', { x: 0, y: 0 })
    history().clear()
    history().undo()
    expect(graph().nodes).toHaveLength(1)
  })

  it('keeps the current viewport when undoing', () => {
    graph().addNode('register', { x: 0, y: 0 })
    graph().storeViewport({ x: 123, y: 45, zoom: 1.5 })
    history().undo()
    expect(graph().viewport).toEqual({ x: 123, y: 45, zoom: 1.5 })
  })
})

describe('duplicateName', () => {
  it('bumps numeric suffixes past used names', () => {
    expect(duplicateName('REG2', new Set(['reg1', 'reg2', 'reg3']))).toBe(
      'REG4',
    )
  })

  it('falls back to _copy suffixes', () => {
    const used = new Set(['acc', 'acc_copy'])
    expect(duplicateName('ACC', used)).toBe('ACC_copy2')
  })
})

describe('duplicateSelection', () => {
  it('copies selected nodes and the wires between them', () => {
    graph().addNode('pc', { x: 0, y: 0 })
    graph().addNode('memory', { x: 100, y: 0 })
    const [pc, mem] = graph().nodes
    if (!pc || !mem) throw new Error('setup failed')
    graph().onConnect({
      source: pc.id,
      sourceHandle: 'out',
      target: mem.id,
      targetHandle: 'addr',
    })
    // Select both nodes.
    useGraphStore.setState({
      nodes: graph().nodes.map((n) => ({ ...n, selected: true })),
    })

    graph().duplicateSelection()

    expect(graph().nodes).toHaveLength(4)
    expect(graph().edges).toHaveLength(2)
    const names = graph()
      .nodes.map((n) => n.data.name)
      .sort()
    expect(new Set(names).size).toBe(4) // all names unique
    // Copies are selected; originals are not.
    const selected = graph().nodes.filter((n) => n.selected)
    expect(selected).toHaveLength(2)
    expect(selected.every((n) => n.position.x % 100 === 32)).toBe(true)
    // The copied wire connects the two copies, not the originals.
    const copyIds = new Set(selected.map((n) => n.id))
    const copiedEdge = graph().edges.find((e) => copyIds.has(e.source))
    expect(copiedEdge && copyIds.has(copiedEdge.target)).toBe(true)

    history().undo()
    expect(graph().nodes).toHaveLength(2)
    expect(graph().edges).toHaveLength(1)
  })

  it('does nothing without a selection', () => {
    graph().addNode('register', { x: 0, y: 0 })
    useGraphStore.setState({
      nodes: graph().nodes.map((n) => ({ ...n, selected: false })),
    })
    const pastBefore = useHistoryStore.getState().past.length
    graph().duplicateSelection()
    expect(graph().nodes).toHaveLength(1)
    expect(useHistoryStore.getState().past).toHaveLength(pastBefore)
  })
})
