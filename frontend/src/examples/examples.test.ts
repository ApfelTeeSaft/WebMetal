import { describe, expect, it } from 'vitest'

import { assemble } from '../asm/assembler'
import type { WmEdge, WmNode } from '../editor/nodeTypes'
import { validateIsa } from '../isa/validateIsa'
import { compileGraph } from '../machine/compileGraph'
import {
  runProgramReference,
  type ReferenceRun,
} from '../machine/cycleReference'
import { parseProjectJson } from '../model/serialize'
import type { ProjectDoc } from '../model/projectSchema'
import { EXAMPLES } from './index'

interface ExampleRun {
  doc: ProjectDoc
  run: ReferenceRun
}

/** Full pipeline with every stage asserted clean. */
function runExample(id: string): ExampleRun {
  const example = EXAMPLES.find((e) => e.id === id)
  if (!example) throw new Error(`example "${id}" is not registered`)

  const parsed = parseProjectJson(JSON.stringify(example.raw))
  if (!parsed.ok) throw new Error(`${id}: ${parsed.error}`)
  const doc = parsed.doc

  // Rebuild editor-shaped nodes/edges the way loadProject does.
  const nodes: WmNode[] = doc.graph.nodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: n.position,
    data: n.data,
  }))
  const edges: WmEdge[] = doc.graph.edges.map((e) => ({
    id: e.id,
    source: e.source,
    sourceHandle: e.sourceHandle,
    target: e.target,
    targetHandle: e.targetHandle,
    data: { kind: e.kind },
  }))

  const compiled = compileGraph(nodes, edges)
  expect(compiled.diagnostics).toEqual([])
  if (!compiled.model) throw new Error(`${id}: graph does not compile`)

  expect(validateIsa(doc.isa, compiled.model)).toEqual([])

  const program = doc.programs[0]
  if (!program) throw new Error(`${id}: no demo program`)
  const assembled = assemble(program.source, doc.isa, compiled.model)
  expect(assembled.diagnostics).toEqual([])
  expect(assembled.ok).toBe(true)

  const run = runProgramReference(
    compiled.model,
    doc.isa,
    assembled.segments,
    10_000,
  )
  expect(run.error).toBeUndefined()
  expect(run.outcome).toBe('halted')
  return { doc, run }
}

function bankOf(run: ReferenceRun, name: string): number[] {
  const values = run.state.banks[name]
  if (!values) throw new Error(`missing bank "${name}"`)
  return values
}

function memoryOf(run: ReferenceRun, name: string): number[] {
  const values = run.state.memories[name]
  if (!values) throw new Error(`missing memory "${name}"`)
  return values
}

describe('bundled examples', () => {
  it('registers three examples with unique ids', () => {
    const ids = EXAMPLES.map((e) => e.id)
    expect(ids).toEqual(['edu-core', 'toy-cpu', 'retro-8'])
    expect(new Set(ids).size).toBe(ids.length)
    for (const example of EXAMPLES) {
      expect(example.name.length).toBeGreaterThan(0)
      expect(example.description.length).toBeGreaterThan(0)
    }
  })

  it('edu-core counts down from 3 and halts', () => {
    const { doc, run } = runExample('edu-core')
    expect(doc.metadata.name).toBe('EDU-CORE')
    // Every block carries documentation.
    for (const node of doc.graph.nodes) {
      if (node.type === 'comment') continue
      expect(node.data.doc.length, node.data.name).toBeGreaterThan(20)
    }
    expect(run.instructions).toBe(11)
    expect(memoryOf(run, 'MEM')[32]).toBe(1)
    expect(bankOf(run, 'ACC')).toEqual([0])
    expect(run.state.flags['Z']).toBe(true)
  })

  it('toy-cpu sums 5..1 into R0 and stores it', () => {
    const { doc, run } = runExample('toy-cpu')
    expect(doc.metadata.name).toBe('TOY-CPU')
    expect(run.instructions).toBe(20)
    expect(bankOf(run, 'R')).toEqual([15, 0, 1, 0])
    expect(memoryOf(run, 'MAIN')[64]).toBe(15)
    expect(run.state.flags['Z']).toBe(true)
  })

  it('retro-8 fills a table with indexed stores', () => {
    const { doc, run } = runExample('retro-8')
    expect(doc.metadata.name).toBe('RETRO-8')
    expect(run.instructions).toBe(28)
    expect(memoryOf(run, 'MEM').slice(96, 101)).toEqual([10, 20, 30, 40, 50])
    expect(bankOf(run, 'ACC')).toEqual([50])
    expect(bankOf(run, 'X')).toEqual([5])
    expect(run.state.flags['Z']).toBe(true)
  })
})
