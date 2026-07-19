import { useAppStore } from '../app/store'
import { Button } from '../ui/Button'
import { useGraphStore } from './graphStore'
import { getNodeTypeDef, type FieldDef, type WmNode } from './nodeTypes'

/**
 * Inspector content: a data-driven property form for the selected node
 * (name, registry fields, documentation), or a summary for edges and
 * multi-selections.
 */

function Field({ node, field }: { node: WmNode; field: FieldDef }) {
  const updateNodeData = useGraphStore((s) => s.updateNodeData)
  const value = node.data.params[field.key] ?? ''
  const id = `field-${node.id}-${field.key}`

  const commit = (raw: string) => {
    let next: string | number = raw
    if (field.kind === 'number') {
      const parsed = Number(raw)
      if (!Number.isFinite(parsed)) return
      next = Math.round(parsed)
      if (field.min !== undefined) next = Math.max(field.min, next)
      if (field.max !== undefined) next = Math.min(field.max, next)
    }
    updateNodeData(node.id, { params: { [field.key]: next } })
  }

  return (
    <label className="inspector-field" htmlFor={id}>
      <span className="inspector-field-label">{field.label}</span>
      {field.kind === 'textarea' ? (
        <textarea
          id={id}
          value={String(value)}
          rows={4}
          onChange={(e) => commit(e.target.value)}
        />
      ) : (
        <input
          id={id}
          type={field.kind === 'number' ? 'number' : 'text'}
          value={value}
          min={field.min}
          max={field.max}
          onChange={(e) => commit(e.target.value)}
        />
      )}
      {field.help ? (
        <span className="inspector-field-help">{field.help}</span>
      ) : null}
    </label>
  )
}

function NodeForm({ node }: { node: WmNode }) {
  const updateNodeData = useGraphStore((s) => s.updateNodeData)
  const def = getNodeTypeDef(node.type)
  if (!def) return null

  return (
    <div className="inspector-form" data-testid="inspector-node-form">
      <div className={`inspector-type-badge cat-${def.category}`}>
        {def.label}
      </div>
      <p className="inspector-description">{def.description}</p>

      <label className="inspector-field" htmlFor={`name-${node.id}`}>
        <span className="inspector-field-label">Name</span>
        <input
          id={`name-${node.id}`}
          data-testid="inspector-name"
          type="text"
          value={node.data.name}
          onChange={(e) => updateNodeData(node.id, { name: e.target.value })}
        />
      </label>

      {def.fields.map((field) => (
        <Field key={field.key} node={node} field={field} />
      ))}

      {def.type !== 'comment' ? (
        <label className="inspector-field" htmlFor={`doc-${node.id}`}>
          <span className="inspector-field-label">Documentation</span>
          <textarea
            id={`doc-${node.id}`}
            value={node.data.doc}
            rows={4}
            placeholder="What does this block do in your design?"
            onChange={(e) => updateNodeData(node.id, { doc: e.target.value })}
          />
        </label>
      ) : null}
    </div>
  )
}

/** Shown when nothing is selected: the project's own metadata. */
function ProjectForm() {
  const projectMeta = useAppStore((s) => s.projectMeta)
  const setProjectMeta = useAppStore((s) => s.setProjectMeta)

  return (
    <div className="inspector" data-testid="inspector-project-form">
      <div className="inspector-form">
        <div className="inspector-type-badge cat-wire">Project</div>
        <label className="inspector-field" htmlFor="project-name">
          <span className="inspector-field-label">Name</span>
          <input
            id="project-name"
            data-testid="project-name-input"
            type="text"
            value={projectMeta.name}
            onChange={(e) => setProjectMeta({ name: e.target.value })}
          />
        </label>
        <label className="inspector-field" htmlFor="project-author">
          <span className="inspector-field-label">Author</span>
          <input
            id="project-author"
            data-testid="project-author-input"
            type="text"
            value={projectMeta.author}
            onChange={(e) => setProjectMeta({ author: e.target.value })}
          />
        </label>
        <label className="inspector-field" htmlFor="project-description">
          <span className="inspector-field-label">Description</span>
          <textarea
            id="project-description"
            value={projectMeta.description}
            rows={5}
            placeholder="What is this CPU design about?"
            onChange={(e) => setProjectMeta({ description: e.target.value })}
          />
        </label>
        <p className="inspector-description">
          Select a block or wire on the canvas to edit it instead.
        </p>
      </div>
    </div>
  )
}

export function Inspector() {
  const nodes = useGraphStore((s) => s.nodes)
  const edges = useGraphStore((s) => s.edges)
  const deleteSelection = useGraphStore((s) => s.deleteSelection)

  const selectedNodes = nodes.filter((n) => n.selected)
  const selectedEdges = edges.filter((e) => e.selected)
  const total = selectedNodes.length + selectedEdges.length

  if (total === 0) {
    return <ProjectForm />
  }

  if (selectedNodes.length === 1 && selectedEdges.length === 0) {
    const node = selectedNodes[0]
    return (
      <div className="inspector">
        {node ? <NodeForm node={node} /> : null}
        <Button className="inspector-delete" onClick={deleteSelection}>
          Delete block
        </Button>
      </div>
    )
  }

  if (selectedEdges.length === 1 && selectedNodes.length === 0) {
    const edge = selectedEdges[0]
    const name = (id: string) =>
      nodes.find((n) => n.id === id)?.data.name ?? '?'
    return (
      <div className="inspector">
        <div className="inspector-form">
          <div className="inspector-type-badge cat-wire">
            {edge?.data?.kind === 'control' ? 'Control wire' : 'Data bus wire'}
          </div>
          <p className="inspector-description">
            {edge ? `${name(edge.source)} -> ${name(edge.target)}` : ''}
          </p>
        </div>
        <Button className="inspector-delete" onClick={deleteSelection}>
          Delete wire
        </Button>
      </div>
    )
  }

  return (
    <div className="inspector">
      <div className="inspector-form">
        <p className="inspector-description">
          {selectedNodes.length} block(s) and {selectedEdges.length} wire(s)
          selected.
        </p>
      </div>
      <Button className="inspector-delete" onClick={deleteSelection}>
        Delete selection
      </Button>
    </div>
  )
}
