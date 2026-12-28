import { api, apiUrl } from './api'

export type ImportResult = {
  ok: true
  imported: Record<string, number>
  skipped: Record<string, number>
  importedTotal: number
  skippedTotal: number
}

export type ExportCounts = Record<string, number>

const COLLECTION_LABELS: Record<string, [singular: string, plural: string]> = {
  tasks: ['task', 'tasks'],
  notes: ['note', 'notes'],
  events: ['event', 'events'],
  inbox: ['inbox capture', 'inbox captures'],
  people: ['person', 'people'],
}

const MAX_TEXT_TASKS = 2000

function countLabel(count: number, key: string): string {
  const [one, many] = COLLECTION_LABELS[key] ?? [key, key]
  return `${count} ${count === 1 ? one : many}`
}

/** Human summary of an import, e.g. "Imported 8 tasks, 3 notes. Skipped 2 tasks already in Buddie." */
export function summarizeImport(result: ImportResult): string {
  const imported = Object.entries(result.imported)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => countLabel(count, key))
  const skipped = Object.entries(result.skipped)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => countLabel(count, key))

  const head = imported.length > 0 ? `Imported ${imported.join(', ')}.` : 'Nothing new to import.'
  const tail = skipped.length > 0 ? ` Skipped ${skipped.join(', ')} already in Buddie.` : ''
  return `${head}${tail}`
}

export type ParsedImport = {
  /** Body posted to /api/data/import. */
  payload: Record<string, unknown>
  /** How the file was understood, for the confirmation copy. */
  source: 'json' | 'text'
}

/**
 * Turns a plain list into tasks. Accepts one item per line, markdown
 * checklists (`- [x] done`), and bullet lines (`- `, `* `, `• `).
 */
export function parseTaskList(text: string): Array<{ title: string; done: boolean }> {
  const lines = text.split(/\r?\n/)
  const tasks: Array<{ title: string; done: boolean }> = []

  for (const raw of lines) {
    let line = raw.trim()
    if (!line) continue

    // Markdown checklist items carry their done state.
    const checklist = /^(?:[-*+]\s+)?\[( |x|X)\]\s*(.+)$/.exec(line)
    if (checklist) {
      const title = checklist[2].trim()
      if (title) tasks.push({ title: title.slice(0, 500), done: checklist[1].toLowerCase() === 'x' })
      if (tasks.length > MAX_TEXT_TASKS) break
      continue
    }

    line = line.replace(/^(?:[-*+•]|\d+[.)])\s+/, '').trim()
    if (!line) continue
    tasks.push({ title: line.slice(0, 500), done: false })
    if (tasks.length > MAX_TEXT_TASKS) break
  }

  return tasks
}

/**
 * Understands either a Buddie JSON export (`{ data: { tasks: [...] } }`), a bare
 * collection map (`{ tasks: [...] }`), an array of items, or a plain text list.
 */
export function parseImportFile(text: string): ParsedImport {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('That file is empty.')

  let parsed: unknown = null
  let isJson = true
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    isJson = false
  }

  if (!isJson) {
    const tasks = parseTaskList(trimmed)
    if (tasks.length === 0) throw new Error('Could not find any tasks in that file.')
    return { payload: { tasks }, source: 'text' }
  }

  if (Array.isArray(parsed)) {
    const items = parsed.filter(
      (value): value is Record<string, unknown> => typeof value === 'object' && value !== null,
    )
    if (items.length === 0 || !items.some((item) => typeof item.title === 'string')) {
      throw new Error('That JSON file does not look like a Buddie export.')
    }
    return { payload: { tasks: items }, source: 'json' }
  }

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('That JSON file does not look like a Buddie export.')
  }

  const root = parsed as Record<string, unknown>
  const known = Object.keys(COLLECTION_LABELS)
  const nested = root.data
  const hasNested =
    typeof nested === 'object' &&
    nested !== null &&
    (Array.isArray(nested) || known.some((key) => Array.isArray((nested as Record<string, unknown>)[key])))

  if (hasNested) return { payload: root, source: 'json' }

  const hasBare = known.some((key) => Array.isArray(root[key]))
  if (hasBare) return { payload: root, source: 'json' }

  throw new Error('That JSON file has no tasks, notes, events, inbox captures or people in it.')
}

export function exportFilename(): string {
  const stamp = new Date().toISOString().slice(0, 10)
  return `buddie-export-${stamp}.json`
}

/** Fetches the account export and hands it to the browser as a download. */
export async function downloadExport(): Promise<{ counts: ExportCounts }> {
  const response = await fetch(apiUrl('/api/data/export'), { credentials: 'include' })
  const text = await response.text()

  if (!response.ok) {
    let message = response.statusText || `Request failed (${response.status})`
    try {
      const parsed = JSON.parse(text) as { error?: string }
      if (parsed.error) message = parsed.error
    } catch {
      // keep the status text
    }
    throw new Error(message)
  }

  if (typeof URL.createObjectURL !== 'function') {
    throw new Error('Your browser blocked the download. Open Buddie in a normal window and try again.')
  }

  let counts: ExportCounts = {}
  try {
    const parsed = JSON.parse(text) as { counts?: ExportCounts }
    counts = parsed.counts ?? {}
  } catch {
    // The download still works without the summary counts.
  }

  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = exportFilename()
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before dropping the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)

  return { counts }
}

export async function importFile(text: string): Promise<ImportResult> {
  const { payload } = parseImportFile(text)
  return api<ImportResult>('/api/data/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
