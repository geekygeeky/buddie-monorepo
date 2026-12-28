import { describe, expect, it } from 'vitest'
import { exportFilename, parseImportFile, parseTaskList, summarizeImport, type ImportResult } from './data-transfer'

function result(imported: Record<string, number>, skipped: Record<string, number>): ImportResult {
  const sum = (counts: Record<string, number>) =>
    Object.values(counts).reduce((total, value) => total + value, 0)
  return { ok: true, imported, skipped, importedTotal: sum(imported), skippedTotal: sum(skipped) }
}

describe('parseTaskList', () => {
  it('reads a plain one-per-line list', () => {
    expect(parseTaskList('Buy milk\n\nCall Ada\n')).toEqual([
      { title: 'Buy milk', done: false },
      { title: 'Call Ada', done: false },
    ])
  })

  it('keeps the done state from markdown checklists', () => {
    expect(parseTaskList('- [x] Ship the release\n- [ ] Write notes')).toEqual([
      { title: 'Ship the release', done: true },
      { title: 'Write notes', done: false },
    ])
  })

  it('strips bullets and numbered prefixes', () => {
    expect(parseTaskList('- Pay rent\n* Call mum\n1. Book dentist\n2) Renew passport')).toEqual([
      { title: 'Pay rent', done: false },
      { title: 'Call mum', done: false },
      { title: 'Book dentist', done: false },
      { title: 'Renew passport', done: false },
    ])
  })
})

describe('parseImportFile', () => {
  it('accepts a full Buddie export', () => {
    const parsed = parseImportFile(
      JSON.stringify({ app: 'buddie', version: 1, data: { tasks: [{ title: 'A' }], notes: [] } }),
    )
    expect(parsed.source).toBe('json')
    expect((parsed.payload as { data: { tasks: unknown[] } }).data.tasks).toHaveLength(1)
  })

  it('accepts a bare collection map', () => {
    const parsed = parseImportFile(JSON.stringify({ tasks: [{ title: 'A' }] }))
    expect(parsed.payload).toEqual({ tasks: [{ title: 'A' }] })
  })

  it('accepts a plain array of tasks', () => {
    const parsed = parseImportFile(JSON.stringify([{ title: 'A' }, { title: 'B' }]))
    expect(parsed.payload).toEqual({ tasks: [{ title: 'A' }, { title: 'B' }] })
  })

  it('falls back to a text list', () => {
    const parsed = parseImportFile('Buy milk\nCall Ada')
    expect(parsed.source).toBe('text')
    expect(parsed.payload).toEqual({
      tasks: [
        { title: 'Buy milk', done: false },
        { title: 'Call Ada', done: false },
      ],
    })
  })

  it('rejects empty or unrelated files with a clear message', () => {
    expect(() => parseImportFile('   ')).toThrow(/empty/i)
    expect(() => parseImportFile('{"hello":"world"}')).toThrow(/no tasks, notes/i)
    expect(() => parseImportFile('{"data":{"somethingElse":[]}}')).toThrow(/no tasks, notes/i)
  })
})

describe('summarizeImport', () => {
  it('uses singular and plural wording correctly', () => {
    expect(summarizeImport(result({ tasks: 1, notes: 3 }, {}))).toBe('Imported 1 task, 3 notes.')
    expect(summarizeImport(result({ tasks: 8 }, { tasks: 2 }))).toBe(
      'Imported 8 tasks. Skipped 2 tasks already in Buddie.',
    )
  })

  it('says so when nothing was new', () => {
    expect(summarizeImport(result({}, { tasks: 3 }))).toBe(
      'Nothing new to import. Skipped 3 tasks already in Buddie.',
    )
  })
})

describe('exportFilename', () => {
  it('dates the file so downloads are easy to tell apart', () => {
    expect(exportFilename()).toMatch(/^buddie-export-\d{4}-\d{2}-\d{2}\.json$/)
  })
})
