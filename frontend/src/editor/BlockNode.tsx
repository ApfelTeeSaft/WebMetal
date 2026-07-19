import { Handle, Position, type NodeProps } from '@xyflow/react'
import { memo } from 'react'

import { useGraphStore } from './graphStore'
import { getNodeTypeDef, portsOf, type PortDef, type WmNode } from './nodeTypes'

/**
 * Generic renderer for every CPU block type; entirely driven by the node-type
 * registry. Inputs dock on the left, outputs on the right; data ports are
 * round, control ports are diamonds.
 */

function PortRow({ port }: { port: PortDef }) {
  const isIn = port.direction === 'in'
  return (
    <div className={isIn ? 'port-row port-row-in' : 'port-row port-row-out'}>
      <Handle
        id={port.id}
        type={isIn ? 'target' : 'source'}
        position={isIn ? Position.Left : Position.Right}
        className={`wm-handle wm-handle-${port.kind}`}
        title={`${port.label} (${port.kind})`}
      />
      <span className="port-label">{port.label}</span>
    </div>
  )
}

export const BlockNode = memo(function BlockNode({
  type,
  data,
  selected,
}: NodeProps<WmNode>) {
  const def = getNodeTypeDef(type)
  if (!def) return null
  const inputs = portsOf(def, 'in')
  const outputs = portsOf(def, 'out')
  const summary = def.summary?.(data.params)

  return (
    <div
      className={`block-node cat-${def.category}${selected ? ' block-node-selected' : ''}`}
      data-testid={`node-${def.type}`}
    >
      <div className="block-node-header">
        <span className="block-node-type">{def.label}</span>
        <span className="block-node-name">{data.name}</span>
      </div>
      <div className="block-node-body">
        <div className="block-node-ports block-node-inputs">
          {inputs.map((port) => (
            <PortRow key={port.id} port={port} />
          ))}
        </div>
        <div className="block-node-mid">
          {summary ? (
            <span className="block-node-summary">{summary}</span>
          ) : null}
        </div>
        <div className="block-node-ports block-node-outputs">
          {outputs.map((port) => (
            <PortRow key={port.id} port={port} />
          ))}
        </div>
      </div>
      {data.doc ? (
        <div className="block-node-doc" title={data.doc}>
          {data.doc}
        </div>
      ) : null}
    </div>
  )
})

/** Sticky-note comment. Text is edited inline (textarea) or in the inspector. */
export const CommentNode = memo(function CommentNode({
  id,
  data,
  selected,
}: NodeProps<WmNode>) {
  const updateNodeData = useGraphStore((s) => s.updateNodeData)
  return (
    <div
      className={`comment-node${selected ? ' block-node-selected' : ''}`}
      data-testid="node-comment"
    >
      <textarea
        className="comment-node-text nodrag"
        value={String(data.params['text'] ?? '')}
        onChange={(e) =>
          updateNodeData(id, { params: { text: e.target.value } })
        }
        aria-label="Comment text"
        rows={3}
      />
    </div>
  )
})
