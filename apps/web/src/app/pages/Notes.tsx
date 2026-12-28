import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import Highlight from '@tiptap/extension-highlight'
import { TableKit } from '@tiptap/extension-table'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import TextAlign from '@tiptap/extension-text-align'
import { Placeholder } from '@tiptap/extensions'
import Icon from '../../components/Icon'
import Sheet from '../../components/Sheet'
import type { Note } from '../../lib/data'
import { bodyToHtml, stripHtml } from '../../lib/noteText'
import { uid } from '../../lib/storage'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { useSyncedCollection } from '../../lib/useSync'
import { useVanish } from '../../lib/useVanish'

const DAY = 86_400_000

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function noteDate(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  if (sameDay(date, now)) return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return 'Yesterday'
  if (now.getTime() - date.getTime() < 7 * DAY) return date.toLocaleDateString('en-GB', { weekday: 'short' })
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function groupLabel(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  if (sameDay(date, now)) return 'Today'

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return 'Yesterday'

  const days = (now.getTime() - date.getTime()) / DAY
  if (days < 7) return 'Previous 7 Days'
  if (days < 30) return 'Previous 30 Days'
  return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function HighlightText({ text, query }: { text: string; query: string }): ReactNode {
  const needle = query.trim().toLowerCase()
  if (!needle) return text

  const haystack = text.toLowerCase()
  const parts: ReactNode[] = []
  let cursor = 0
  let index = haystack.indexOf(needle)
  let key = 0

  while (index !== -1) {
    if (index > cursor) parts.push(text.slice(cursor, index))
    parts.push(
      <mark key={key++} className="rounded-[3px] bg-ember-soft px-0.5 text-inherit">
        {text.slice(index, index + needle.length)}
      </mark>,
    )
    cursor = index + needle.length
    index = haystack.indexOf(needle, cursor)
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return <>{parts}</>
}

type NoteRowProps = {
  note: Note
  active: boolean
  vanishing: boolean
  query: string
  onSelect: () => void
  onDelete: () => void
}

function NoteRow({ note, active, vanishing, query, onSelect, onDelete }: NoteRowProps) {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ x: number; y: number; base: number; horizontal: boolean | null } | null>(null)

  const plain = stripHtml(note.body)
  const snippet = plain.split('\n').find((line) => line.trim()) ?? 'No additional text'

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse') return
    drag.current = { x: event.clientX, y: event.clientY, base: offset, horizontal: null }
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // capture is best-effort
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y

    if (current.horizontal === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      current.horizontal = Math.abs(dx) > Math.abs(dy)
      if (current.horizontal) setDragging(true)
    }
    if (!current.horizontal) return
    setOffset(Math.max(-88, Math.min(0, current.base + dx)))
  }

  function onPointerUp() {
    if (drag.current?.horizontal) setOffset(offset < -44 ? -88 : 0)
    drag.current = null
    setDragging(false)
  }

  return (
    <div className={`item-enter relative overflow-hidden border-b border-line/60 last:border-b-0 ${vanishing ? 'vanish-away' : ''}`}>
      <button
        type="button"
        onClick={onDelete}
        className={`absolute inset-y-0 right-0 flex w-22 flex-col items-center justify-center gap-1 bg-ember text-[10.5px] font-semibold text-paper ${vanishing ? 'invisible' : ''}`}
      >
        <Icon name="trash" className="size-4" />
        Delete
      </button>

      <div
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onSelect()
          }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={() => {
          if (offset !== 0) {
            setOffset(0)
            return
          }
          onSelect()
        }}
        style={{
          transform: `translateX(${offset}px)`,
          transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`relative flex touch-pan-y select-none items-start gap-3 bg-white px-4 py-3.5 text-left transition-colors active:bg-paper ${
          active ? 'bg-ember-soft/50' : ''
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className={`truncate text-[14px] font-semibold ${active ? 'text-ember-deep' : 'text-ink'}`}>
              <HighlightText text={note.title || 'New Note'} query={query} />
            </p>
            <span className="shrink-0 text-[11px] text-muted">{noteDate(note.updatedAt)}</span>
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted">
            {note.pinned && <Icon name="pin" className="size-3 shrink-0" />}
            <span className="truncate">
              <HighlightText text={snippet} query={query} />
            </span>
          </p>
        </div>
      </div>
    </div>
  )
}

function BubbleButton({
  label,
  active = false,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      // Keep the text selection while tapping the bubble.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`grid h-8 min-w-8 shrink-0 place-items-center rounded-full px-1.5 transition-colors active:scale-95 ${
        active ? 'bg-ember-soft text-ember-deep' : 'text-ink/75 hover:bg-cream'
      }`}
    >
      {children}
    </button>
  )
}

const FAB_SIZE = 44

type Corner = 'tl' | 'tr' | 'bl' | 'br'

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function cornerStyle(corner: Corner): CSSProperties {
  const style: CSSProperties = {}
  if (corner === 'tl' || corner === 'bl') style.left = 12
  else style.right = 12
  if (corner === 'tl' || corner === 'tr') style.top = 12
  else style.bottom = 'calc(env(safe-area-inset-bottom) + 12px)'
  return style
}

function ToolButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
  className = '',
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick?: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-9 min-w-9 place-items-center rounded-full px-1.5 transition-colors active:scale-95 disabled:opacity-25 ${
        active ? 'bg-ember-soft text-ember-deep' : 'text-ink/70 hover:bg-cream'
      } ${className}`}
    >
      {children}
    </button>
  )
}

type NoteEditorProps = {
  note: Note
  saved: boolean
  showPreview: boolean
  fullscreen: boolean
  onChange: (patch: Partial<Pick<Note, 'title' | 'body'>>) => void
  onClose: () => void
  onMenu: () => void
  onTogglePreview: () => void
  onToggleFullscreen: () => void
}

function NoteEditor({
  note,
  saved,
  showPreview,
  fullscreen,
  onChange,
  onClose,
  onMenu,
  onTogglePreview,
  onToggleFullscreen,
}: NoteEditorProps) {
  const [formatOpen, setFormatOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [corner, setCorner] = useState<Corner>(() => {
    try {
      const raw = localStorage.getItem('buddie.fab.corner')
      if (raw === 'tl' || raw === 'tr' || raw === 'bl' || raw === 'br') return raw
    } catch {
      // ignore
    }
    return 'br'
  })
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null)
  const [keyboardInset, setKeyboardInset] = useState(0)
  const titleRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const dragOffset = useRef({ dx: 0, dy: 0 })
  const fabMoved = useRef(false)

  // Keep the toolbar above the on-screen keyboard (iOS overlays it instead of
  // resizing the layout viewport).
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      setKeyboardInset(inset > 80 ? inset : 0)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true },
      }),
      Highlight,
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({ placeholder: 'Start writing…' }),
    ],
    content: bodyToHtml(note.body),
    editorProps: {
      attributes: {
        class: 'note-content focus:outline-none',
      },
    },
    onUpdate: ({ editor: current }) => onChange({ body: current.getHTML() }),
  })

  // The editor is keyed per note, so seed the title once.
  useEffect(() => {
    const element = titleRef.current
    if (!element) return
    element.textContent = note.title
    if (!note.title && !stripHtml(note.body)) element.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Formatting runs without focus so the keyboard stays hidden while the tray
  // is open; it comes back when the tray is dismissed.
  function closeFormat() {
    setFormatOpen(false)
    editor.commands.focus()
  }

  function toggleFormat() {
    if (formatOpen) {
      closeFormat()
      return
    }
    setFormatOpen(true)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    editor.commands.blur()
  }

  function fabPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    const area = areaRef.current
    if (!area) return
    const areaRect = area.getBoundingClientRect()
    const rect = event.currentTarget.getBoundingClientRect()
    dragOffset.current = { dx: event.clientX - rect.left, dy: event.clientY - rect.top }
    fabMoved.current = false
    setDragPos({ x: rect.left - areaRect.left, y: rect.top - areaRect.top })
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // best effort
    }
  }

  function fabPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const area = areaRef.current
    if (!area || !dragPos) return
    fabMoved.current = true
    const rect = area.getBoundingClientRect()
    setDragPos({
      x: clamp(event.clientX - rect.left - dragOffset.current.dx, 8, rect.width - FAB_SIZE - 8),
      y: clamp(event.clientY - rect.top - dragOffset.current.dy, 8, rect.height - FAB_SIZE - 8),
    })
  }

  function fabPointerUp() {
    if (!dragPos) return
    if (fabMoved.current) {
      const area = areaRef.current
      if (area) {
        const rect = area.getBoundingClientRect()
        const centerX = dragPos.x + FAB_SIZE / 2
        const centerY = dragPos.y + FAB_SIZE / 2
        const next = `${centerY < rect.height / 2 ? 't' : 'b'}${
          centerX < rect.width / 2 ? 'l' : 'r'
        }` as Corner
        setCorner(next)
        try {
          localStorage.setItem('buddie.fab.corner', next)
        } catch {
          // ignore
        }
      }
    }
    setDragPos(null)
  }

  const fabSide: 'left' | 'right' = corner === 'tl' || corner === 'bl' ? 'left' : 'right'
  const fabStyle: CSSProperties = dragPos ? { left: dragPos.x, top: dragPos.y } : cornerStyle(corner)
  const rowStyle: CSSProperties = {
    ...(fabSide === 'right' ? { right: 12 + FAB_SIZE + 10 } : { left: 12 + FAB_SIZE + 10 }),
    ...(corner === 'tl' || corner === 'tr'
      ? { top: 12 }
      : { bottom: 'calc(env(safe-area-inset-bottom) + 12px)' }),
    transformOrigin: fabSide === 'right' ? 'right center' : 'left center',
  }

  const isDesktop = useMediaQuery('(min-width: 1024px)')

  const styles = [
    { label: 'Title', active: editor.isActive('heading', { level: 1 }), run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(), className: 'font-serif italic text-[15px]' },
    { label: 'Heading', active: editor.isActive('heading', { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), className: 'text-[13px] font-semibold' },
    { label: 'Subheading', active: editor.isActive('heading', { level: 3 }), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run(), className: 'text-[12px]' },
    { label: 'Body', active: editor.isActive('paragraph'), run: () => editor.chain().focus().setParagraph().run(), className: 'text-[12px]' },
  ]

  const editorNode = (
    <div
      data-no-pull
      className={`animate-push fixed inset-0 z-55 flex flex-col bg-paper ${
        fullscreen ? '' : 'lg:static lg:z-auto lg:min-h-0 lg:flex-1'
      }`}
      style={keyboardInset > 0 ? { paddingBottom: keyboardInset } : undefined}
    >
      <header className="flex items-center justify-between gap-2 border-b border-line/70 px-3 pb-2 pt-[max(env(safe-area-inset-top),8px)] lg:px-5 lg:pt-3">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to notes"
          className="grid size-9 place-items-center rounded-full bg-cream text-ink active:scale-95 lg:hidden"
        >
          <Icon name="chevron" className="size-4.5 rotate-180" />
        </button>

        <p className="hidden text-[11px] font-semibold uppercase tracking-[0.14em] text-muted lg:block">
          {new Date(note.updatedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
        </p>

        <div className="flex items-center gap-1.5">
          <span
            className={`mr-1 hidden text-[11px] text-muted transition-opacity duration-300 sm:inline ${
              saved ? 'opacity-100' : 'opacity-0'
            }`}
          >
            Saved
          </span>
          <button
            type="button"
            onClick={onTogglePreview}
            aria-label={showPreview ? 'Hide note list' : 'Show note list'}
            aria-pressed={showPreview}
            className={`hidden size-9 place-items-center rounded-full active:scale-95 lg:grid ${
              showPreview ? 'bg-ink text-paper' : 'bg-cream/70 text-ink'
            }`}
          >
            <Icon name="panel" className="size-4" />
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
            className="hidden size-9 place-items-center rounded-full bg-cream/70 text-ink active:scale-95 lg:grid"
          >
            <Icon name={fullscreen ? 'collapse' : 'expand'} className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().undo().run()}
            disabled={!editor.can().undo()}
            aria-label="Undo"
            className="grid size-9 place-items-center rounded-full bg-cream/70 text-ink active:scale-95 disabled:opacity-30"
          >
            <Icon name="undo" className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().redo().run()}
            disabled={!editor.can().redo()}
            aria-label="Redo"
            className="grid size-9 place-items-center rounded-full bg-cream/70 text-ink active:scale-95 disabled:opacity-30"
          >
            <Icon name="redo" className="size-4" />
          </button>
          <button
            type="button"
            onClick={onMenu}
            aria-label="Note options"
            className="grid size-9 place-items-center rounded-full bg-cream/70 text-ink active:scale-95"
          >
            <Icon name="more" className="size-5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Done editing"
            className="grid size-9 place-items-center rounded-full bg-ember text-paper active:scale-95 lg:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        <div ref={areaRef} className="relative min-h-0 flex-1">
          <div
            className="h-full overflow-y-auto overscroll-contain px-5 pb-8 pt-4 lg:px-8 lg:pt-6"
            onFocusCapture={() => setFormatOpen(false)}
          >
          {/* contenteditable instead of <input>: iOS shows no keyboard accessory bar for it */}
          <div
            ref={titleRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-label="Title"
            aria-multiline="false"
            data-placeholder="Title"
            onInput={(event) => onChange({ title: (event.currentTarget.textContent ?? '').replace(/\n/g, ' ') })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                editor.commands.focus('start')
              }
            }}
            onPaste={(event) => {
              event.preventDefault()
              const text = event.clipboardData.getData('text/plain').replace(/\n/g, ' ')
              document.execCommand('insertText', false, text)
            }}
            className="note-title w-full wrap-break-word text-[22px] font-semibold tracking-[-0.01em] outline-none"
          />
          <EditorContent editor={editor} className="mt-3" />

          <BubbleMenu
            editor={editor}
            appendTo={() => document.body}
            className="z-60"
            options={{ placement: 'top', offset: 10 }}
          >
            <div className="no-scrollbar flex max-w-[calc(100vw-24px)] items-center gap-0.5 overflow-x-auto rounded-full border border-line bg-white/95 p-1 shadow-[0_12px_30px_-12px_rgb(25_23_18/0.35)] backdrop-blur-md">
              <BubbleButton label="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
                <span className="text-[14px] font-bold">B</span>
              </BubbleButton>
              <BubbleButton label="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
                <span className="font-serif text-[15px] italic">I</span>
              </BubbleButton>
              <BubbleButton label="Underline" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
                <span className="text-[14px] underline">U</span>
              </BubbleButton>
              <BubbleButton label="Highlight" active={editor.isActive('highlight')} onClick={() => editor.chain().focus().toggleHighlight().run()}>
                <span className="size-3 rounded-full bg-[#f4d64b]" />
              </BubbleButton>

              <span className="mx-0.5 h-4 w-px shrink-0 bg-line" />

              <BubbleButton label="Title" active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
                <span className="font-serif text-[15px] font-semibold">T</span>
              </BubbleButton>
              <BubbleButton label="Heading" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
                <span className="text-[13px] font-semibold">T</span>
              </BubbleButton>
              <BubbleButton label="Subheading" active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
                <span className="text-[11.5px] font-semibold">T</span>
              </BubbleButton>
              <BubbleButton label="Body text" active={editor.isActive('paragraph')} onClick={() => editor.chain().focus().setParagraph().run()}>
                <span className="text-[10.5px] font-medium">Aa</span>
              </BubbleButton>

              <span className="mx-0.5 h-4 w-px shrink-0 bg-line" />

              <BubbleButton label="Quote" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
                <span className="text-[16px] leading-none">“</span>
              </BubbleButton>
              <BubbleButton label="Checklist" active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()}>
                <Icon name="check" className="size-4" />
              </BubbleButton>
            </div>
          </BubbleMenu>
          </div>

          {toolsOpen && (
            <div
              style={rowStyle}
              className="animate-tools absolute z-20 flex items-center gap-0.5 rounded-full border border-line bg-white/95 p-1 shadow-[0_12px_30px_-14px_rgb(25_23_18/0.4)] backdrop-blur-md"
            >
              <ToolButton
                label="Format"
                active={formatOpen}
                onClick={() => {
                  setToolsOpen(false)
                  toggleFormat()
                }}
              >
                <span className="font-serif text-[17px] leading-none">Aa</span>
              </ToolButton>
              <ToolButton
                label="Checklist"
                active={editor.isActive('taskList')}
                onClick={() => editor.chain().focus().toggleTaskList().run()}
              >
                <Icon name="check" className="size-4.5" />
              </ToolButton>
              <ToolButton
                label="Insert table"
                onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
              >
                <Icon name="table" className="size-4.5" />
              </ToolButton>
              <ToolButton label="Attach file (coming soon)" disabled>
                <Icon name="paperclip" className="size-4.5" />
              </ToolButton>
              <ToolButton
                label="Highlight"
                active={editor.isActive('highlight')}
                onClick={() => editor.chain().focus().toggleHighlight().run()}
              >
                <span className="size-3.5 rounded-full bg-[#f4d64b]" />
              </ToolButton>
            </div>
          )}

          <button
            type="button"
            aria-label="Toggle formatting toolbar"
            aria-expanded={toolsOpen}
            title="Tools (drag to a corner)"
            onPointerDown={fabPointerDown}
            onPointerMove={fabPointerMove}
            onPointerUp={fabPointerUp}
            onPointerCancel={fabPointerUp}
            onClick={() => {
              if (fabMoved.current) {
                fabMoved.current = false
                return
              }
              setToolsOpen((open) => !open)
            }}
            style={{ ...fabStyle, width: FAB_SIZE, height: FAB_SIZE, touchAction: 'none' }}
            className={`absolute z-20 grid place-items-center rounded-full bg-ink text-paper shadow-[0_10px_24px_-8px_rgb(25_23_18/0.5)] active:scale-95 lg:hidden ${
              toolsOpen ? 'ring-2 ring-ember/50' : ''
            } ${dragPos ? 'scale-105 opacity-90' : ''}`}
          >
            <span className="font-serif text-[19px] leading-none">Aa</span>
          </button>
        </div>

        {formatOpen && (
          <div className="border-t border-line/70 bg-paper px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 lg:px-5">
            <div className="flex items-center justify-between px-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Format</p>
              <button
                type="button"
                onClick={closeFormat}
                aria-label="Close format panel"
                className="grid size-7 place-items-center rounded-full text-muted hover:bg-cream"
              >
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-cream p-1">
              {styles.map((style) => (
                <button
                  key={style.label}
                  type="button"
                  onClick={style.run}
                  aria-pressed={style.active}
                  className={`rounded-lg px-1 py-2 transition-colors ${style.className} ${
                    style.active ? 'bg-ink text-paper shadow-sm' : 'text-ink/60 hover:text-ink'
                  }`}
                >
                  {style.label}
                </button>
              ))}
            </div>

            {/* One scrollable strip keeps the tray compact on small screens */}
            <div className="no-scrollbar -mx-1 mt-2 flex touch-pan-x items-center gap-0.5 overflow-x-auto overscroll-x-contain px-1 pb-0.5">
              <ToolButton label="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} className="shrink-0">
                <span className="text-[15px] font-bold">B</span>
              </ToolButton>
              <ToolButton label="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} className="shrink-0">
                <span className="font-serif text-[16px] italic">I</span>
              </ToolButton>
              <ToolButton label="Underline" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} className="shrink-0">
                <span className="text-[15px] underline">U</span>
              </ToolButton>
              <ToolButton label="Strikethrough" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()} className="shrink-0">
                <span className="text-[15px] line-through">S</span>
              </ToolButton>
              <ToolButton label="Highlight" active={editor.isActive('highlight')} onClick={() => editor.chain().focus().toggleHighlight().run()} className="shrink-0">
                <span className="size-3.5 rounded-full bg-[#f4d64b]" />
              </ToolButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolButton label="Bullet list" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} className="shrink-0">
                <Icon name="list-bullet" className="size-4.5" />
              </ToolButton>
              <ToolButton label="Numbered list" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} className="shrink-0">
                <span className="text-[12px] font-semibold">1.</span>
              </ToolButton>
              <ToolButton label="Checklist" active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()} className="shrink-0">
                <Icon name="check" className="size-4.5" />
              </ToolButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolButton label="Align left" active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()} className="shrink-0">
                <Icon name="align-left" className="size-4.5" />
              </ToolButton>
              <ToolButton label="Align center" active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()} className="shrink-0">
                <Icon name="align-center" className="size-4.5" />
              </ToolButton>
              <ToolButton label="Align right" active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()} className="shrink-0">
                <Icon name="align-right" className="size-4.5" />
              </ToolButton>

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolButton
                label="Insert table"
                onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                className="w-auto shrink-0 gap-1.5 px-2.5 text-[12px]"
              >
                <Icon name="table" className="size-4" /> Table
              </ToolButton>
              {editor.isActive('table') && (
                <>
                  <ToolButton label="Add row below" onClick={() => editor.chain().focus().addRowAfter().run()} className="w-auto shrink-0 px-2.5 text-[12px]">
                    + Row
                  </ToolButton>
                  <ToolButton label="Add column" onClick={() => editor.chain().focus().addColumnAfter().run()} className="w-auto shrink-0 px-2.5 text-[12px]">
                    + Col
                  </ToolButton>
                  <ToolButton label="Delete table" onClick={() => editor.chain().focus().deleteTable().run()} className="w-auto shrink-0 px-2.5 text-[12px] text-ember-deep">
                    Delete
                  </ToolButton>
                </>
              )}

              <span className="mx-1 h-5 w-px shrink-0 bg-line" />

              <ToolButton
                label="Clear formatting"
                onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
                className="w-auto shrink-0 px-2.5 text-[12px]"
              >
                Clear
              </ToolButton>
            </div>
          </div>
        )}

        <div className="hidden px-3 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 lg:block">
          <div className="mx-auto flex w-full max-w-md items-center gap-0.5 rounded-full border border-line/80 bg-white/90 px-2 py-1.5 shadow-[0_10px_30px_-14px_rgb(25_23_18/0.3)] backdrop-blur-md">
            <ToolButton
              label="Format"
              active={formatOpen}
              onClick={toggleFormat}
              className="flex-1"
            >
              <span className="font-serif text-[17px] leading-none">Aa</span>
            </ToolButton>
            <ToolButton
              label="Checklist"
              active={editor.isActive('taskList')}
              onClick={() => editor.chain().focus().toggleTaskList().run()}
              className="flex-1"
            >
              <Icon name="check" className="size-4.5" />
            </ToolButton>
            <ToolButton
              label="Insert table"
              onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
              className="flex-1"
            >
              <Icon name="table" className="size-4.5" />
            </ToolButton>
            <ToolButton label="Attach file (coming soon)" disabled className="flex-1">
              <Icon name="paperclip" className="size-4.5" />
            </ToolButton>
            <ToolButton
              label="Highlight"
              active={editor.isActive('highlight')}
              onClick={() => editor.chain().focus().toggleHighlight().run()}
              className="flex-1"
            >
              <span className="size-3.5 rounded-full bg-[#f4d64b]" />
            </ToolButton>
          </div>
        </div>
      </div>
    </div>
  )

  // Portal on mobile: no ancestor transform/stacking context can capture the
  // fixed overlay. Desktop renders inline in the split view.
  return isDesktop ? editorNode : createPortal(editorNode, document.body)
}

export default function Notes() {
  const { items: notes, ready, create, update, remove } = useSyncedCollection<Note>('notes', 'buddie.notes')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [noteToDelete, setNoteToDelete] = useState<string | null>(null)
  const { isVanishing, vanish } = useVanish(remove)
  const [saved, setSaved] = useState(false)
  const [showPreview, setShowPreview] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)

  const searchRef = useRef<HTMLInputElement>(null)
  const savedTimer = useRef<number | undefined>(undefined)

  const selected = notes.find((note) => note.id === selectedId) ?? null
  const pendingDelete = notes.find((note) => note.id === noteToDelete) ?? null

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = notes
      .filter((note) => !q || `${note.title} ${stripHtml(note.body)}`.toLowerCase().includes(q))
      .sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt.localeCompare(a.updatedAt),
      )

    const pinned = filtered.filter((note) => note.pinned)
    const rest = filtered.filter((note) => !note.pinned)

    const byLabel = new Map<string, Note[]>()
    for (const note of rest) {
      const label = groupLabel(note.updatedAt)
      const bucket = byLabel.get(label)
      if (bucket) bucket.push(note)
      else byLabel.set(label, [note])
    }

    const grouped = [...byLabel.entries()].map(([label, items]) => ({ label, notes: items }))
    return pinned.length > 0 ? [{ label: 'Pinned', notes: pinned }, ...grouped] : grouped
  }, [notes, query])

  useEffect(() => () => window.clearTimeout(savedTimer.current), [])

  // Keep the page behind the mobile editor from scrolling.
  useEffect(() => {
    if (!selectedId) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [selectedId])

  function flashSaved() {
    setSaved(true)
    window.clearTimeout(savedTimer.current)
    savedTimer.current = window.setTimeout(() => setSaved(false), 1400)
  }

  function updateNote(id: string, patch: Partial<Pick<Note, 'title' | 'body'>>) {
    update(id, patch)
    flashSaved()
  }

  function isEmptyNote(note: Note | undefined): boolean {
    return Boolean(note && !note.title.trim() && !stripHtml(note.body).trim())
  }

  function cleanupEmpty(id: string) {
    if (isEmptyNote(notes.find((item) => item.id === id))) remove(id)
  }

  function createNote() {
    if (selectedId) cleanupEmpty(selectedId)
    const note: Note = { id: uid(), title: '', body: '', updatedAt: new Date().toISOString(), pinned: false }
    create(note)
    setSelectedId(note.id)
  }

  function selectNote(id: string) {
    if (selectedId && selectedId !== id) cleanupEmpty(selectedId)
    setSelectedId(id)
  }

  function closeEditor() {
    if (selectedId) cleanupEmpty(selectedId)
    setSelectedId(null)
    setFullscreen(false)
  }

  function deleteNote(id: string) {
    vanish(id)
    setNoteToDelete(null)
    setSelectedId(null)
    setFullscreen(false)
    setMenuOpen(false)
  }

  function togglePin(id: string) {
    const note = notes.find((item) => item.id === id)
    if (note) update(id, { pinned: !note.pinned })
  }

  // Keyboard shortcuts, kept stable across renders.
  function handleEscape() {
    if (fullscreen) setFullscreen(false)
    else closeEditor()
  }

  const actions = useRef({ createNote, handleEscape })
  actions.current = { createNote, handleEscape }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const mod = event.metaKey || event.ctrlKey
      if (mod && event.key.toLowerCase() === 'n') {
        event.preventDefault()
        actions.current.createNote()
      } else if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      } else if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        actions.current.handleEscape()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="lg:flex lg:h-[calc(100dvh-6rem)] lg:flex-col">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] md:text-[28px]">Notes</h1>
          <p className="mt-1 text-sm text-muted">
            {notes.length} {notes.length === 1 ? 'note' : 'notes'}
          </p>
        </div>
        <button
          type="button"
          onClick={createNote}
          aria-label="New note"
          data-tour="notes-new"
          className="grid size-9 place-items-center rounded-full bg-ink text-paper transition-transform active:scale-95"
        >
          <Icon name="compose" className="size-4.5" />
        </button>
      </div>

      <div className="mt-4 flex min-h-0 flex-1 flex-col lg:mt-5 lg:flex-row lg:overflow-hidden lg:rounded-2xl lg:border lg:border-line lg:bg-white">
        <div
          className={`min-h-0 w-full flex-col lg:w-[320px] lg:shrink-0 lg:border-r lg:border-line ${
            selected ? (showPreview ? 'hidden lg:flex' : 'hidden') : 'flex'
          }`}
        >
          <div className="px-4 pt-4">
            <div className="flex items-center gap-2 rounded-xl bg-cream px-3 py-2.5">
              <Icon name="search" className="size-4 shrink-0 text-muted" />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search"
                className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted/60 lg:text-[13.5px]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="shrink-0 text-muted active:opacity-60"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              )}
            </div>
          </div>

          <div className="mt-2 min-h-0 flex-1 pb-2 lg:overflow-y-auto">
            {groups.length === 0 ? (
              <div className="px-4 py-12 text-center text-[13px] text-muted">
                {query
                  ? `No notes matching “${query}”`
                  : ready
                    ? 'No notes yet. Tap the compose button.'
                    : 'Syncing notes…'}
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.label}>
                  <p className="px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted/80">
                    {group.label}
                  </p>
                  {group.notes.map((note) => (
                    <NoteRow
                      key={note.id}
                      note={note}
                      active={note.id === selectedId}
                      vanishing={isVanishing(note.id)}
                      query={query}
                      onSelect={() => selectNote(note.id)}
                      onDelete={() => setNoteToDelete(note.id)}
                    />
                  ))}
                </div>
              ))
            )}
          </div>
        </div>

        {selected ? (
          <NoteEditor
            key={selected.id}
            note={selected}
            saved={saved}
            showPreview={showPreview}
            fullscreen={fullscreen}
            onChange={(patch) => updateNote(selected.id, patch)}
            onClose={closeEditor}
            onMenu={() => setMenuOpen(true)}
            onTogglePreview={() => setShowPreview((value) => !value)}
            onToggleFullscreen={() => setFullscreen((value) => !value)}
          />
        ) : (
          <div className="hidden flex-1 flex-col items-center justify-center gap-3 p-8 text-center lg:flex">
            <span className="grid size-12 place-items-center rounded-2xl bg-cream text-muted">
              <Icon name="note" className="size-5" />
            </span>
            <p className="text-sm font-semibold">No note selected</p>
            <p className="max-w-55 text-[12.5px] leading-relaxed text-muted">
              Pick a note from the list or start a new one.
            </p>
            <button
              type="button"
              onClick={createNote}
              className="mt-1 rounded-full bg-ink px-4 py-2 text-[12.5px] font-semibold text-paper active:scale-95"
            >
              New note
            </button>
          </div>
        )}
      </div>

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title="Note options">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              if (selected) togglePin(selected.id)
              setMenuOpen(false)
            }}
            className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-left text-[13.5px] font-medium active:scale-[0.99]"
          >
            <Icon name="pin" className="size-4" />
            {selected?.pinned ? 'Unpin note' : 'Pin note'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (selected) setNoteToDelete(selected.id)
              setMenuOpen(false)
            }}
            className="flex items-center gap-3 rounded-xl border border-ember/20 bg-ember-soft px-4 py-3 text-left text-[13.5px] font-medium text-ember-deep active:scale-[0.99]"
          >
            <Icon name="trash" className="size-4" />
            Delete note
          </button>
        </div>
      </Sheet>

      <Sheet
        open={pendingDelete !== null}
        onClose={() => setNoteToDelete(null)}
        title="Delete note?"
        description="This can’t be undone."
      >
        {pendingDelete && (
          <div>
            <div className="rounded-xl border border-line bg-white px-4 py-3">
              <p className="truncate text-[13.5px] font-semibold">{pendingDelete.title || 'New Note'}</p>
              <p className="mt-0.5 line-clamp-1 text-[12px] text-muted">
                {stripHtml(pendingDelete.body) || 'Empty note'}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNoteToDelete(null)}
                className="rounded-full border border-line bg-white px-4 py-3 text-[13.5px] font-medium active:scale-[0.99]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteNote(pendingDelete.id)}
                className="rounded-full bg-ember px-4 py-3 text-[13.5px] font-semibold text-paper active:scale-[0.99]"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
