import eduCore from '../../../examples/edu-core/edu-core.webmetal.json'
import retro8 from '../../../examples/retro-8/retro-8.webmetal.json'
import toyCpu from '../../../examples/toy-cpu/toy-cpu.webmetal.json'

export interface ExampleDef {
  id: string
  name: string
  tagline: string
  description: string
  /** Raw project document; validated on open like any import. */
  raw: unknown
}

export const EXAMPLES: ExampleDef[] = [
  {
    id: 'edu-core',
    name: 'EDU-CORE',
    tagline: 'Start here - one accumulator, six instructions',
    description:
      'The smallest machine that can run a real loop. Every block and every ' +
      'instruction is documented; the demo program counts down from 3, ' +
      'storing each value to memory.',
    raw: eduCore,
  },
  {
    id: 'toy-cpu',
    name: 'TOY-CPU',
    tagline: 'Four registers and register-to-register arithmetic',
    description:
      'Adds a register file with two read ports, load/store instructions, ' +
      'and jumps. The demo sums the numbers 5..1 into R0 and stores the ' +
      'result to memory.',
    raw: toyCpu,
  },
  {
    id: 'retro-8',
    name: 'RETRO-8',
    tagline: 'An original 8-bit machine with three addressing modes',
    description:
      'Accumulator plus X index register, Z/N/C flags, and immediate, ' +
      'absolute, and X-indexed addressing. The demo fills a five-entry ' +
      'table in memory using indexed stores.',
    raw: retro8,
  },
]
