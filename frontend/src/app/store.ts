/**
 * App-level Zustand store.
 *
 * Two slices for now:
 *  - UI slice: theme, panel visibility/sizes, dialogs. Purely presentational
 *    state; nothing here belongs in an exported project file.
 *  - Project slice: placeholder until Phase 4 introduces the versioned
 *    project document (metadata, graph, ISA, programs).
 */
import { create } from 'zustand'

import { applyTheme, nextTheme, readInitialTheme, type Theme } from './theme'

export type PanelSide = 'toolbox' | 'inspector' | 'bottom'

/** Sizing limits per panel, px. Keeps resize drags within usable bounds. */
export const PANEL_LIMITS: Record<
  PanelSide,
  { min: number; max: number; initial: number }
> = {
  toolbox: { min: 160, max: 400, initial: 224 },
  inspector: { min: 200, max: 480, initial: 280 },
  bottom: { min: 120, max: 480, initial: 200 },
}

export function clampPanelSize(side: PanelSide, px: number): number {
  const { min, max } = PANEL_LIMITS[side]
  return Math.min(max, Math.max(min, Math.round(px)))
}

export type AppView = 'architecture' | 'isa' | 'run'

interface UiSlice {
  theme: Theme
  /** Which main view fills the center area. */
  view: AppView
  /** Panel visibility, keyed by side. */
  panelOpen: Record<PanelSide, boolean>
  /** Panel size in px (width for side panels, height for the bottom panel). */
  panelSize: Record<PanelSide, number>
  aboutOpen: boolean
  examplesOpen: boolean
  helpOpen: boolean
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
  setView: (view: AppView) => void
  togglePanel: (side: PanelSide) => void
  setPanelSize: (side: PanelSide, px: number) => void
  setAboutOpen: (open: boolean) => void
  setExamplesOpen: (open: boolean) => void
  setHelpOpen: (open: boolean) => void
}

export interface ProjectMeta {
  name: string
  author: string
  description: string
  /** ISO timestamp set when the project is created; preserved on import. */
  createdAt: string
}

export const DEFAULT_PROJECT_META: ProjectMeta = {
  name: 'Untitled CPU',
  author: '',
  description: '',
  createdAt: '',
}

interface ProjectSlice {
  /** Project metadata; the graph itself lives in the editor's graph store. */
  projectMeta: ProjectMeta
  setProjectMeta: (patch: Partial<ProjectMeta>) => void
}

export type AppState = UiSlice & ProjectSlice

export const useAppStore = create<AppState>()((set) => ({
  // --- UI slice ---
  theme: readInitialTheme(),
  view: 'architecture',
  panelOpen: { toolbox: true, inspector: true, bottom: true },
  panelSize: {
    toolbox: PANEL_LIMITS.toolbox.initial,
    inspector: PANEL_LIMITS.inspector.initial,
    bottom: PANEL_LIMITS.bottom.initial,
  },
  aboutOpen: false,
  examplesOpen: false,
  helpOpen: false,
  setTheme: (theme) => {
    applyTheme(theme)
    set({ theme })
  },
  toggleTheme: () => {
    set((state) => {
      const theme = nextTheme(state.theme)
      applyTheme(theme)
      return { theme }
    })
  },
  setView: (view) => set({ view }),
  togglePanel: (side) => {
    set((state) => ({
      panelOpen: { ...state.panelOpen, [side]: !state.panelOpen[side] },
    }))
  },
  setPanelSize: (side, px) => {
    set((state) => ({
      panelSize: { ...state.panelSize, [side]: clampPanelSize(side, px) },
    }))
  },
  setAboutOpen: (open) => set({ aboutOpen: open }),
  setExamplesOpen: (open) => set({ examplesOpen: open }),
  setHelpOpen: (open) => set({ helpOpen: open }),

  // --- Project slice ---
  projectMeta: { ...DEFAULT_PROJECT_META },
  setProjectMeta: (patch) =>
    set((state) => ({ projectMeta: { ...state.projectMeta, ...patch } })),
}))
