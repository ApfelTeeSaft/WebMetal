import { beforeEach, describe, expect, it } from 'vitest'

import { nextNodeName, useGraphStore } from './graphStore'

beforeEach(() => {
  useGraphStore.setState({ nodes: [], edges: [] })
})

const add = (type: string) =>
  useGraphStore.getState().addNode(type, { x: 0, y: 0 })

describe('addNode', () => {
  it('adds a node with defaults from the registry and selects it', () => {
    add('register')
    const [node] = useGraphStore.getState().nodes
    expect(node?.type).toBe('register')
    expect(node?.data.name).toBe('REG1')
    expect(node?.data.params['width']).toBe(8)
    expect(node?.selected).toBe(true)
  })

  it('auto-increments names per type', () => {
    add('register')
    add('register')
    add('alu')
    const names = useGraphStore.getState().nodes.map((n) => n.data.name)
    expect(names).toEqual(['REG1', 'REG2', 'ALU1'])
  })

  it('ignores unknown types', () => {
    useGraphStore.getState().addNode('bogus', { x: 0, y: 0 })
    expect(useGraphStore.getState().nodes).toHaveLength(0)
  })
})

describe('nextNodeName', () => {
  it('fills after the highest existing suffix', () => {
    add('register')
    add('register')
    const nodes = useGraphStore.getState().nodes
    expect(nextNodeName(nodes, 'register')).toBe('REG3')
    expect(nextNodeName(nodes, 'memory')).toBe('MEM1')
  })
})

describe('onConnect', () => {
  it('creates a typed edge for valid connections only', () => {
    add('register')
    add('alu')
    const [reg, alu] = useGraphStore.getState().nodes
    if (!reg || !alu) throw new Error('setup failed')

    // Invalid: data out -> control in
    useGraphStore.getState().onConnect({
      source: reg.id,
      sourceHandle: 'out',
      target: alu.id,
      targetHandle: 'op',
    })
    expect(useGraphStore.getState().edges).toHaveLength(0)

    // Valid: data out -> data in
    useGraphStore.getState().onConnect({
      source: reg.id,
      sourceHandle: 'out',
      target: alu.id,
      targetHandle: 'a',
    })
    const [edge] = useGraphStore.getState().edges
    expect(edge?.data?.kind).toBe('data')
    expect(edge?.className).toBe('edge-data')
  })
})

describe('updateNodeData', () => {
  it('merges name/doc and params separately', () => {
    add('register')
    const id = useGraphStore.getState().nodes[0]?.id ?? ''
    useGraphStore.getState().updateNodeData(id, { name: 'ACC' })
    useGraphStore.getState().updateNodeData(id, { params: { width: 16 } })
    const node = useGraphStore.getState().nodes[0]
    expect(node?.data.name).toBe('ACC')
    expect(node?.data.params).toEqual({ width: 16 })
  })
})

describe('deleteSelection', () => {
  it('removes selected nodes and their edges', () => {
    add('register')
    add('alu')
    const [reg, alu] = useGraphStore.getState().nodes
    if (!reg || !alu) throw new Error('setup failed')
    useGraphStore.getState().onConnect({
      source: reg.id,
      sourceHandle: 'out',
      target: alu.id,
      targetHandle: 'a',
    })
    // addNode leaves only the ALU selected.
    useGraphStore.getState().deleteSelection()
    const { nodes, edges } = useGraphStore.getState()
    expect(nodes.map((n) => n.data.name)).toEqual(['REG1'])
    expect(edges).toHaveLength(0)
  })
})
