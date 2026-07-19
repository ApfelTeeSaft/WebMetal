import type { MachineModel } from '../machine/machineModel'
import type { Dst, MicroOp, Src } from '../machine/microOps'

/** Context the editors need: the compiled model and operand field names. */
export interface MicroOpEditorCtx {
  model: MachineModel | null
  operandNames: string[]
}

/** A sensible blank micro-op of the given type, seeded from the model. */
export function defaultMicroOp(
  op: MicroOp['op'],
  ctx: MicroOpEditorCtx,
): MicroOp {
  const src: Src = { kind: 'const', value: 0 }
  const dst: Dst = { kind: 'temp', index: 0 }
  const memory = ctx.model?.memories[0]?.name ?? ''
  const flag = ctx.model?.flags[0] ?? ''
  switch (op) {
    case 'move':
      return { op: 'move', dst, src }
    case 'alu':
      return {
        op: 'alu',
        fn: 'add',
        width: ctx.model?.banks[0]?.width ?? 8,
        dst,
        a: src,
        b: { kind: 'const', value: 0 },
        setFlags: false,
      }
    case 'load':
      return { op: 'load', memory, dst, addr: src }
    case 'store':
      return {
        op: 'store',
        memory,
        addr: src,
        src: { kind: 'const', value: 0 },
      }
    case 'setFlag':
      return { op: 'setFlag', name: flag, src: { kind: 'const', value: 1 } }
    case 'jump':
      return { op: 'jump', target: src }
    case 'branch':
      return { op: 'branch', flag, ifSet: true, target: src }
    case 'halt':
      return { op: 'halt' }
  }
}
