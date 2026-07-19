import { beforeEach, describe, expect, it } from 'vitest'

import { useProgramStore } from '../asm/programStore'
import { DEFAULT_PROJECT_META, useAppStore } from '../app/store'
import { useGraphStore } from '../editor/graphStore'
import { defaultIsa } from '../isa/isaModel'
import { useIsaStore } from '../isa/isaStore'
import {
  PROJECT_STORAGE_KEY,
  restoreProjectFromStorage,
  saveProjectToStorage,
} from './persistence'

/** Minimal in-memory Storage implementation for node-environment tests. */
function fakeStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  }
}

beforeEach(() => {
  useGraphStore.setState({
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    revision: 0,
  })
  useIsaStore.setState({ isa: defaultIsa(), selectedId: null })
  useProgramStore.getState().resetPrograms()
  useAppStore.setState({ projectMeta: { ...DEFAULT_PROJECT_META } })
})

describe('save + restore via storage', () => {
  it('round-trips the current project', () => {
    useGraphStore.getState().addNode('memory', { x: 48, y: 16 })
    useAppStore.getState().setProjectMeta({ name: 'Persisted CPU' })

    const storage = fakeStorage()
    expect(saveProjectToStorage(storage)).toBe(true)

    // Wipe and restore.
    useGraphStore.setState({
      nodes: [],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
      revision: 0,
    })
    useAppStore.setState({ projectMeta: { ...DEFAULT_PROJECT_META } })

    expect(restoreProjectFromStorage(storage)).toBe(true)
    expect(useGraphStore.getState().nodes).toHaveLength(1)
    expect(useAppStore.getState().projectMeta.name).toBe('Persisted CPU')
  })

  it('returns false when nothing is stored', () => {
    expect(restoreProjectFromStorage(fakeStorage())).toBe(false)
  })

  it('drops a corrupt autosave instead of failing startup', () => {
    const storage = fakeStorage()
    storage.setItem(PROJECT_STORAGE_KEY, '{broken json')
    expect(restoreProjectFromStorage(storage)).toBe(false)
    expect(storage.getItem(PROJECT_STORAGE_KEY)).toBeNull()
  })

  it('handles a null storage gracefully', () => {
    expect(saveProjectToStorage(null)).toBe(false)
    expect(restoreProjectFromStorage(null)).toBe(false)
  })
})
