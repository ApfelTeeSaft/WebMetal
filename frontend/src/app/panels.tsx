import { useState } from 'react'

import { AssemblyTab, OutputTab } from '../asm/AsmPanel'
import { goToLine } from '../asm/editorNav'
import { Inspector } from '../editor/Inspector'
import { Toolbox } from '../editor/Toolbox'
import { Button } from '../ui/Button'
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
} from '../ui/icons'
import { PanelHeader } from '../ui/PanelHeader'
import { Tabs } from '../ui/Tabs'
import { useAppStore } from './store'
import { usePanelResize } from './usePanelResize'

function CollapsedRail({
  label,
  side,
  onExpand,
}: {
  label: string
  side: 'left' | 'right'
  onExpand: () => void
}) {
  return (
    <div className="panel-rail">
      <Button
        variant="icon"
        onClick={onExpand}
        title={`Show ${label}`}
        aria-label={`Show ${label}`}
      >
        {side === 'left' ? <ChevronRightIcon /> : <ChevronLeftIcon />}
      </Button>
      <span className="panel-rail-label">{label}</span>
    </div>
  )
}

export function ToolboxPanel() {
  const open = useAppStore((s) => s.panelOpen.toolbox)
  const width = useAppStore((s) => s.panelSize.toolbox)
  const togglePanel = useAppStore((s) => s.togglePanel)
  const resize = usePanelResize('toolbox', 1)

  if (!open) {
    return (
      <CollapsedRail
        label="Toolbox"
        side="left"
        onExpand={() => togglePanel('toolbox')}
      />
    )
  }

  return (
    <>
      <aside
        className="panel panel-toolbox"
        style={{ width }}
        data-testid="toolbox-panel"
      >
        <PanelHeader title="Toolbox">
          <Button
            variant="icon"
            onClick={() => togglePanel('toolbox')}
            title="Hide toolbox"
            aria-label="Hide toolbox"
            data-testid="toolbox-collapse"
          >
            <ChevronLeftIcon />
          </Button>
        </PanelHeader>
        <div className="panel-body">
          <Toolbox />
        </div>
      </aside>
      <div
        className="resize-handle resize-handle-x"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize toolbox"
        tabIndex={0}
        onPointerDown={resize.onPointerDown}
        onKeyDown={resize.onKeyDown}
      />
    </>
  )
}

export function InspectorPanel() {
  const open = useAppStore((s) => s.panelOpen.inspector)
  const width = useAppStore((s) => s.panelSize.inspector)
  const togglePanel = useAppStore((s) => s.togglePanel)
  const resize = usePanelResize('inspector', -1)

  if (!open) {
    return (
      <CollapsedRail
        label="Inspector"
        side="right"
        onExpand={() => togglePanel('inspector')}
      />
    )
  }

  return (
    <>
      <div
        className="resize-handle resize-handle-x"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize inspector"
        tabIndex={0}
        onPointerDown={resize.onPointerDown}
        onKeyDown={resize.onKeyDown}
      />
      <aside
        className="panel panel-inspector"
        style={{ width }}
        data-testid="inspector-panel"
      >
        <PanelHeader title="Inspector">
          <Button
            variant="icon"
            onClick={() => togglePanel('inspector')}
            title="Hide inspector"
            aria-label="Hide inspector"
          >
            <ChevronRightIcon />
          </Button>
        </PanelHeader>
        <div className="panel-body">
          <Inspector />
        </div>
      </aside>
    </>
  )
}

export function BottomPanel() {
  const open = useAppStore((s) => s.panelOpen.bottom)
  const height = useAppStore((s) => s.panelSize.bottom)
  const togglePanel = useAppStore((s) => s.togglePanel)
  const resize = usePanelResize('bottom', -1)
  const [tab, setTab] = useState('assembly')

  if (!open) {
    return (
      <div className="panel-rail panel-rail-bottom">
        <Button
          variant="icon"
          onClick={() => togglePanel('bottom')}
          title="Show assembly &amp; output panel"
          aria-label="Show assembly and output panel"
        >
          <ChevronUpIcon />
        </Button>
        <span className="panel-rail-label-h">Assembly &amp; Output</span>
      </div>
    )
  }

  return (
    <>
      <div
        className="resize-handle resize-handle-y"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize bottom panel"
        tabIndex={0}
        onPointerDown={resize.onPointerDown}
        onKeyDown={resize.onKeyDown}
      />
      <section
        className="panel panel-bottom"
        style={{ height }}
        data-testid="bottom-panel"
      >
        <div className="panel-bottom-bar">
          <Tabs
            items={[
              { id: 'assembly', label: 'Assembly' },
              { id: 'output', label: 'Output' },
            ]}
            active={tab}
            onChange={setTab}
          />
          <Button
            variant="icon"
            onClick={() => togglePanel('bottom')}
            title="Hide panel"
            aria-label="Hide bottom panel"
          >
            <ChevronDownIcon />
          </Button>
        </div>
        {/* Keep the editor mounted while Output is shown so its state
            (undo history, cursor) survives tab switches. */}
        <div
          className="panel-tab-slot"
          style={tab === 'assembly' ? undefined : { display: 'none' }}
        >
          <AssemblyTab onAssembled={() => setTab('output')} />
        </div>
        {tab === 'output' ? (
          <OutputTab
            onNavigate={(line) => {
              setTab('assembly')
              // Wait for the tab switch to unhide the editor before jumping.
              requestAnimationFrame(() => goToLine(line))
            }}
          />
        ) : null}
      </section>
    </>
  )
}
