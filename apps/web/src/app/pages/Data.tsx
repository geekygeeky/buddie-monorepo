import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../../components/Icon'
import { toast } from '../../components/Toast'
import {
  downloadExport,
  importFile,
  summarizeImport,
  type ImportResult,
} from '../../lib/data-transfer'
import { resyncCollections } from '../../lib/useSync'
import { PageHeader } from '../ui'

const exportSummary = (counts: Record<string, number>): string => {
  const labels: [key: string, one: string, many: string][] = [
    ['tasks', 'task', 'tasks'],
    ['notes', 'note', 'notes'],
    ['events', 'event', 'events'],
    ['inbox', 'inbox capture', 'inbox captures'],
    ['people', 'person', 'people'],
  ]
  const parts = labels
    .filter(([key]) => (counts[key] ?? 0) > 0)
    .map(([key, one, many]) => {
      const count = counts[key] ?? 0
      return `${count} ${count === 1 ? one : many}`
    })
  if (parts.length === 0) return 'Your export is empty. Nothing to take out yet.'
  return `Exported ${parts.join(', ')}.`
}

export default function Data() {
  const fileInput = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function handleImportFile(file: File) {
    setImporting(true)
    setError(null)
    setResult(null)
    try {
      const text = await file.text()
      const outcome = await importFile(text)
      setResult(outcome)
      // Pull the new rows into the open collections without a reload.
      resyncCollections()
      toast({
        title: outcome.importedTotal > 0 ? 'Import finished' : 'Nothing new to import',
        description: summarizeImport(outcome),
        variant: outcome.importedTotal > 0 ? 'success' : 'default',
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not import that file.'
      setError(message)
      toast({ title: "Couldn't import", description: message, variant: 'error' })
    } finally {
      setImporting(false)
    }
  }

  function openImport() {
    setError(null)
    setResult(null)
    fileInput.current?.click()
  }

  async function handleExport() {
    setExporting(true)
    setError(null)
    try {
      const { counts } = await downloadExport()
      toast({ title: 'Export downloaded', description: exportSummary(counts), variant: 'success' })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not prepare your export.'
      setError(message)
      toast({ title: "Couldn't export", description: message, variant: 'error' })
    } finally {
      setExporting(false)
    }
  }

  const buttonClass =
    'flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl border border-line bg-white text-[15px] font-medium text-ink transition-colors hover:bg-cream active:scale-[0.99] disabled:opacity-60'

  return (
    <div>
      <PageHeader
        title={<span className="font-serif text-[30px] font-normal tracking-tight md:text-[34px]">Import &amp; export</span>}
        subtitle="Bring your backlog in; take everything out whenever you like."
      />

      <div className="divide-y divide-line rounded-3xl border border-line bg-white">
        <section className="p-5 sm:p-6">
          <h2 className="text-[15px] font-semibold">Import your data</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
            From a Buddie export (JSON) or a plain text list: one task per line. Duplicates are skipped.
          </p>
          <input
            ref={fileInput}
            type="file"
            accept=".json,.txt,.md,application/json,text/plain"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Reset so picking the same file again still fires a change.
              event.target.value = ''
              if (file) void handleImportFile(file)
            }}
          />
          <button type="button" onClick={openImport} disabled={importing} className={`mt-4 ${buttonClass}`}>
            <Icon name="upload" className="size-4.5" />
            {importing ? 'Importing…' : 'Import'}
          </button>
          {result && (
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">{summarizeImport(result)}</p>
          )}
        </section>

        <section className="p-5 sm:p-6">
          <h2 className="text-[15px] font-semibold">Export your data</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
            Every task, note, event, inbox capture and person as JSON.
          </p>
          <button type="button" onClick={handleExport} disabled={exporting} className={`mt-4 ${buttonClass}`}>
            <Icon name="download" className="size-4.5" />
            {exporting ? 'Preparing…' : 'Download'}
          </button>
        </section>

        <section className="p-5 sm:p-6">
          <h2 className="text-[15px] font-semibold">Privacy</h2>
          <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
            What Buddie stores, where it lives, and your rights.
          </p>
          <Link to="/app/privacy" className={`mt-4 ${buttonClass}`}>
            Read
          </Link>
        </section>
      </div>

      {error && (
        <div className="mt-4 rounded-2xl border border-ember/30 bg-ember-soft px-4 py-3 text-[12.5px] text-ember-deep">
          {error}
        </div>
      )}
    </div>
  )
}
