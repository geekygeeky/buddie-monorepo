const HTML_TAG = /<\/?[a-z][\s\S]*>/i

export function isHtml(value: string): boolean {
  return HTML_TAG.test(value)
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function textToHtml(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return '<p></p>'
  return trimmed
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

/**
 * Note bodies are HTML from the rich editor, but older notes (and notes saved
 * from the Inbox) may still be plain text. Normalise on the way in.
 */
export function bodyToHtml(body: string): string {
  return isHtml(body) ? body : textToHtml(body)
}

/** Plain text for previews, search and word counts. */
export function stripHtml(html: string): string {
  if (!isHtml(html)) return html.trim()

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
  }
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
