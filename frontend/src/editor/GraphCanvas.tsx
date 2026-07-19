import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type IsValidConnection,
  type NodeTypes,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useCallback, useEffect, type DragEvent } from 'react'

import { useAppStore } from '../app/store'
import { checkpoint } from '../model/history'
import { Button } from '../ui/Button'
import './editor.css'
import { BlockNode, CommentNode } from './BlockNode'
import { checkConnection } from './graphRules'
import { useGraphStore } from './graphStore'
import {
  CATEGORY_COLORS,
  getNodeTypeDef,
  NODE_TYPE_DEFS,
  type WmEdge,
  type WmNode,
} from './nodeTypes'

/** MIME type used for toolbox -> canvas drag-and-drop. */
export const DND_MIME = 'application/webmetal-node-type'

// Stable nodeTypes map: every registry type renders through BlockNode except
// the comment sticky note.
const nodeTypes: NodeTypes = Object.fromEntries(
  NODE_TYPE_DEFS.map((def) => [
    def.type,
    def.type === 'comment' ? CommentNode : BlockNode,
  ]),
)

export function GraphCanvas() {
  const nodes = useGraphStore((s) => s.nodes)
  const edges = useGraphStore((s) => s.edges)
  const onNodesChange = useGraphStore((s) => s.onNodesChange)
  const onEdgesChange = useGraphStore((s) => s.onEdgesChange)
  const onConnect = useGraphStore((s) => s.onConnect)
  const addNode = useGraphStore((s) => s.addNode)
  const storeViewport = useGraphStore((s) => s.storeViewport)
  const revision = useGraphStore((s) => s.revision)
  const theme = useAppStore((s) => s.theme)
  const setExamplesOpen = useAppStore((s) => s.setExamplesOpen)
  const setHelpOpen = useAppStore((s) => s.setHelpOpen)
  const { screenToFlowPosition, setViewport } = useReactFlow()

  // When the graph is replaced wholesale (import/restore/new project), apply
  // the document's viewport so the layout appears exactly as it was saved.
  useEffect(() => {
    if (revision > 0) {
      void setViewport(useGraphStore.getState().viewport)
    }
  }, [revision, setViewport])

  const isValidConnection: IsValidConnection<WmEdge> = useCallback((conn) => {
    const { nodes, edges } = useGraphStore.getState()
    return checkConnection(nodes, edges, {
      source: conn.source,
      target: conn.target,
      sourceHandle: conn.sourceHandle ?? null,
      targetHandle: conn.targetHandle ?? null,
    }).ok
  }, [])

  const onDragOver = useCallback((event: DragEvent) => {
    if (event.dataTransfer.types.includes(DND_MIME)) {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  const onDrop = useCallback(
    (event: DragEvent) => {
      const type = event.dataTransfer.getData(DND_MIME)
      if (!getNodeTypeDef(type)) return
      event.preventDefault()
      addNode(
        type,
        screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      )
    },
    [addNode, screenToFlowPosition],
  )

  return (
    <div className="canvas-area" data-testid="canvas-area">
      <ReactFlow<WmNode, WmEdge>
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStart={() => checkpoint()}
        isValidConnection={isValidConnection}
        nodeTypes={nodeTypes}
        colorMode={theme}
        defaultViewport={useGraphStore.getState().viewport}
        onViewportChange={storeViewport}
        onDragOver={onDragOver}
        onDrop={onDrop}
        snapToGrid
        snapGrid={[16, 16]}
        deleteKeyCode={['Backspace', 'Delete']}
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        minZoom={0.2}
        maxZoom={2.5}
        fitView={false}
        proOptions={{ hideAttribution: false }}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
        <Controls />
        <MiniMap
          pannable
          zoomable
          nodeColor={(node) =>
            CATEGORY_COLORS[getNodeTypeDef(node.type)?.category ?? 'annotation']
          }
        />
      </ReactFlow>
      {nodes.length === 0 ? (
        <div className="canvas-empty" data-testid="canvas-empty">
          <div className="canvas-empty-card">
            <h3>An empty canvas</h3>
            <p>
              Drag blocks from the Toolbox to design a CPU - or start from a
              complete, documented machine.
            </p>
            <div className="canvas-empty-actions">
              <Button variant="solid" onClick={() => setExamplesOpen(true)}>
                Open an example
              </Button>
              <Button onClick={() => setHelpOpen(true)}>Getting started</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
