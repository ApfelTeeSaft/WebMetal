/** Browser file download/upload helpers for `.webmetal.json` documents. */
import { loadProject, parseProjectJson, projectToJson } from './serialize'
import type { ProjectDoc } from './projectSchema'

/** Import arbitrary text as a project, with a user-visible error on failure. */
export function importProjectText(text: string): boolean {
  const parsed = parseProjectJson(text)
  if (!parsed.ok) {
    window.alert(`Could not import project: ${parsed.error}`)
    return false
  }
  loadProject(parsed.doc)
  return true
}

/** "My 8-bit CPU!" -> "my-8-bit-cpu.webmetal.json" */
export function projectFileName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'project'}.webmetal.json`
}

export function downloadProjectFile(doc: ProjectDoc): void {
  const blob = new Blob([projectToJson(doc)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = projectFileName(doc.metadata.name)
  anchor.click()
  URL.revokeObjectURL(url)
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsText(file)
  })
}
