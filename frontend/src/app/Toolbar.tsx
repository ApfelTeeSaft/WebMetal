import { useRef, type ChangeEvent } from 'react'

import { useGraphStore } from '../editor/graphStore'
import { useDebugStore } from '../emulator/debugStore'
import {
  downloadProjectFile,
  importProjectText,
  readFileAsText,
} from '../model/fileIO'
import { useHistoryStore } from '../model/history'
import { newProject, snapshotProject } from '../model/serialize'
import { Button } from '../ui/Button'
import { HelpIcon, MoonIcon, RedoIcon, SunIcon, UndoIcon } from '../ui/icons'
import { APP_NAME } from './meta'
import { MOD_LABEL } from './shortcuts'
import { useAppStore } from './store'

/**
 * Top toolbar: app identity on the left, project actions in the middle,
 * view controls on the right.
 */
export function Toolbar() {
  const theme = useAppStore((s) => s.theme)
  const toggleTheme = useAppStore((s) => s.toggleTheme)
  const setHelpOpen = useAppStore((s) => s.setHelpOpen)
  const setExamplesOpen = useAppStore((s) => s.setExamplesOpen)
  const canUndo = useHistoryStore((s) => s.past.length > 0)
  const canRedo = useHistoryStore((s) => s.future.length > 0)
  const undo = useHistoryStore((s) => s.undo)
  const redo = useHistoryStore((s) => s.redo)
  const projectName = useAppStore((s) => s.projectMeta.name)
  const view = useAppStore((s) => s.view)
  const setView = useAppStore((s) => s.setView)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const onNew = () => {
    const hasContent = useGraphStore.getState().nodes.length > 0
    if (
      hasContent &&
      !window.confirm('Start a new project? Unsaved changes will be lost.')
    ) {
      return
    }
    newProject()
  }

  const onExport = () => downloadProjectFile(snapshotProject())

  const onImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = '' // allow re-importing the same file
    if (!file) return
    try {
      importProjectText(await readFileAsText(file))
    } catch {
      window.alert('Could not read the selected file.')
    }
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Main toolbar">
      <div className="toolbar-brand">
        <span className="toolbar-chip" aria-hidden="true">
          WM
        </span>
        <span className="toolbar-title">{APP_NAME}</span>
        <span
          className="toolbar-project"
          title="Current project"
          data-testid="toolbar-project-name"
        >
          {projectName}
        </span>
      </div>

      <div className="toolbar-tabs" role="tablist" aria-label="Main view">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'architecture'}
          className={view === 'architecture' ? 'tab tab-active' : 'tab'}
          onClick={() => setView('architecture')}
          data-testid="view-architecture"
        >
          Architecture
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'isa'}
          className={view === 'isa' ? 'tab tab-active' : 'tab'}
          onClick={() => setView('isa')}
          data-testid="view-isa"
        >
          Instruction Set
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'run'}
          className={view === 'run' ? 'tab tab-active' : 'tab'}
          onClick={() => setView('run')}
          data-testid="view-run"
        >
          Run
        </button>
      </div>

      <div className="toolbar-actions">
        <Button
          variant="icon"
          onClick={undo}
          disabled={!canUndo}
          title={`Undo (${MOD_LABEL}+Z)`}
          aria-label="Undo"
          data-testid="action-undo"
        >
          <UndoIcon />
        </Button>
        <Button
          variant="icon"
          onClick={redo}
          disabled={!canRedo}
          title={`Redo (${MOD_LABEL}+Shift+Z)`}
          aria-label="Redo"
          data-testid="action-redo"
        >
          <RedoIcon />
        </Button>
        <Button
          onClick={onNew}
          title="Start a new empty project"
          data-testid="action-new"
        >
          New
        </Button>
        <Button
          onClick={() => setExamplesOpen(true)}
          title="Open a bundled example project"
          data-testid="action-examples"
        >
          Examples
        </Button>
        <Button
          onClick={() => fileInputRef.current?.click()}
          title="Import a .webmetal.json project file"
          data-testid="action-import"
        >
          Import
        </Button>
        <Button
          onClick={onExport}
          title="Export the project as a .webmetal.json file"
          data-testid="action-export"
        >
          Export
        </Button>
        <Button
          variant="solid"
          onClick={() => {
            setView('run')
            void useDebugStore.getState().loadIntoEngine()
          }}
          title="Assemble the active program and open the debugger"
          data-testid="action-run"
        >
          Run
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={onImportFile}
          data-testid="import-file-input"
        />
      </div>

      <div className="toolbar-view">
        <Button
          variant="icon"
          onClick={toggleTheme}
          title={
            theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
          }
          aria-label={
            theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
          }
          data-testid="theme-toggle"
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </Button>
        <Button
          variant="icon"
          onClick={() => setHelpOpen(true)}
          title="Help & getting started (?)"
          aria-label="Help and getting started"
          data-testid="help-open"
        >
          <HelpIcon />
        </Button>
      </div>
    </div>
  )
}
