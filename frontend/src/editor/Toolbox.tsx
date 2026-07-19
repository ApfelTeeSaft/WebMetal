import { useReactFlow } from '@xyflow/react'
import type { DragEvent } from 'react'

import { DND_MIME } from './GraphCanvas'
import { useGraphStore } from './graphStore'
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  NODE_TYPE_DEFS,
  type NodeTypeDef,
} from './nodeTypes'

/**
 * The block palette. Blocks are dragged onto the canvas (HTML5 dnd) or
 * clicked to add at the canvas center - the keyboard/screen-reader path.
 */

function ToolboxItem({ def }: { def: NodeTypeDef }) {
  const addNode = useGraphStore((s) => s.addNode)
  const { screenToFlowPosition } = useReactFlow()

  const onDragStart = (event: DragEvent) => {
    event.dataTransfer.setData(DND_MIME, def.type)
    event.dataTransfer.effectAllowed = 'copy'
  }

  const addAtCenter = () => {
    const pane = document.querySelector('.react-flow')
    const rect = pane?.getBoundingClientRect()
    const center = rect
      ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      : { x: 300, y: 200 }
    // Nudge so repeated clicks don't stack exactly on top of each other.
    const n = useGraphStore.getState().nodes.length
    const pos = screenToFlowPosition(center)
    addNode(def.type, { x: pos.x + (n % 5) * 24, y: pos.y + (n % 5) * 24 })
  }

  return (
    <button
      type="button"
      className={`toolbox-item cat-${def.category}`}
      draggable
      onDragStart={onDragStart}
      onClick={addAtCenter}
      title={`${def.description}\n\nDrag onto the canvas, or click to add.`}
      data-node-type={def.type}
    >
      <span className="toolbox-item-swatch" aria-hidden="true" />
      {def.label}
    </button>
  )
}

export function Toolbox() {
  return (
    <div className="toolbox">
      {CATEGORY_ORDER.map((category) => {
        const defs = NODE_TYPE_DEFS.filter((d) => d.category === category)
        if (defs.length === 0) return null
        return (
          <section key={category} className="toolbox-group">
            <h3 className="toolbox-group-title">{CATEGORY_LABELS[category]}</h3>
            {defs.map((def) => (
              <ToolboxItem key={def.type} def={def} />
            ))}
          </section>
        )
      })}
    </div>
  )
}
