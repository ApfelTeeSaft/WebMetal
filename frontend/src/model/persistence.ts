import { useAppStore } from '../app/store'
import { useGraphStore } from '../editor/graphStore'
import { useProgramStore } from '../asm/programStore'
import { useIsaStore } from '../isa/isaStore'
import {
  loadProject,
  parseProjectJson,
  projectToJson,
  snapshotProject,
} from './serialize'

export const PROJECT_STORAGE_KEY = 'webmetal.project'
const DEBOUNCE_MS = 500

function defaultStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function saveProjectToStorage(
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(PROJECT_STORAGE_KEY, projectToJson(snapshotProject()))
    return true
  } catch {
    // Quota exceeded or storage blocked - autosave is best-effort.
    return false
  }
}

/** Restore the autosaved project, if any. Returns true when one was loaded. */
export function restoreProjectFromStorage(
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false
  let text: string | null = null
  try {
    text = storage.getItem(PROJECT_STORAGE_KEY)
  } catch {
    return false
  }
  if (!text) return false
  const parsed = parseProjectJson(text)
  if (!parsed.ok) {
    // A corrupt autosave must not brick startup; drop it.
    try {
      storage.removeItem(PROJECT_STORAGE_KEY)
    } catch {
      /* ignore */
    }
    return false
  }
  loadProject(parsed.doc)
  return true
}

/**
 * Wire up autosave: restore once, then subscribe to both stores with a
 * debounced save. Call exactly once at startup (before first render, so the
 * canvas mounts with the restored viewport).
 */
export function initPersistence(): void {
  restoreProjectFromStorage()

  let timer: ReturnType<typeof setTimeout> | undefined
  const scheduleSave = () => {
    clearTimeout(timer)
    timer = setTimeout(() => saveProjectToStorage(), DEBOUNCE_MS)
  }

  useGraphStore.subscribe(scheduleSave)
  useIsaStore.subscribe((state, prev) => {
    if (state.isa !== prev.isa) scheduleSave()
  })
  useProgramStore.subscribe((state, prev) => {
    if (state.programs !== prev.programs) scheduleSave()
  })
  useAppStore.subscribe((state, prev) => {
    if (state.projectMeta !== prev.projectMeta) scheduleSave()
  })
  window.addEventListener('beforeunload', () => {
    clearTimeout(timer)
    saveProjectToStorage()
  })
}
