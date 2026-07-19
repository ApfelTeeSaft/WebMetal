import {
  RangeSet,
  StateEffect,
  StateField,
  type Extension,
} from '@codemirror/state'
import {
  Decoration,
  EditorView,
  gutter,
  GutterMarker,
  type DecorationSet,
} from '@codemirror/view'

// ---- breakpoint gutter ----

const marker = new (class extends GutterMarker {
  override toDOM() {
    const dot = document.createElement('span')
    dot.className = 'cm-breakpoint-dot'
    dot.textContent = '●'
    return dot
  }
})()

/** Replace the full set of breakpoint lines (1-based). */
export const setBreakpointLinesEffect = StateEffect.define<number[]>()

const breakpointField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(set, tr) {
    let next = set.map(tr.changes)
    for (const effect of tr.effects) {
      if (effect.is(setBreakpointLinesEffect)) {
        const ranges = effect.value
          .filter((line) => line >= 1 && line <= tr.state.doc.lines)
          .map((line) => marker.range(tr.state.doc.line(line).from))
        next = RangeSet.of(ranges, true)
      }
    }
    return next
  },
})

export function breakpointGutter(onToggle: (line: number) => void): Extension {
  return [
    breakpointField,
    gutter({
      class: 'cm-breakpoint-gutter',
      markers: (view) => view.state.field(breakpointField),
      initialSpacer: () => marker,
      domEventHandlers: {
        mousedown(view, block) {
          onToggle(view.state.doc.lineAt(block.from).number)
          return true
        },
      },
    }),
  ]
}

// ---- current-instruction line highlight ----

/** Set (1-based) or clear the highlighted execution line. */
export const setExecLineEffect = StateEffect.define<number | null>()

const execLineDecoration = Decoration.line({ class: 'cm-exec-line' })

export const execLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    let next = deco.map(tr.changes)
    for (const effect of tr.effects) {
      if (effect.is(setExecLineEffect)) {
        if (
          effect.value === null ||
          effect.value < 1 ||
          effect.value > tr.state.doc.lines
        ) {
          next = Decoration.none
        } else {
          next = Decoration.set([
            execLineDecoration.range(tr.state.doc.line(effect.value).from),
          ])
        }
      }
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field),
})
