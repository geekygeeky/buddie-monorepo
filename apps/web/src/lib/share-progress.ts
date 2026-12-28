import { isDark } from './theme'

export type ProgressDay = { date: string; count: number }

type ShareImageInput = {
  data: ProgressDay[]
  total: number
  streak: number
  days: number
  url: string
}

const PALETTE = {
  light: {
    bg: '#faf9f5',
    card: '#f1efe8',
    ink: '#191712',
    muted: '#6f6a5e',
    line: '#e5e1d6',
    ember: '#e4562b',
  },
  dark: {
    bg: '#12110f',
    card: '#1b1a17',
    ink: '#f4f1e9',
    muted: '#a8a295',
    line: '#33302a',
    ember: '#f06a45',
  },
} as const

const W = 1080
const H = 1080
const PAD = 72
const COLS = 12
const ROWS = 7
const CELL = 56
const GAP = 10
const CARD_PAD = 40

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function emberAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function levelFor(count: number, max: number) {
  if (count <= 0) return 0
  if (max <= 1) return 4
  const ratio = count / max
  if (ratio <= 0.25) return 1
  if (ratio <= 0.5) return 2
  if (ratio <= 0.75) return 3
  return 4
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/**
 * Renders the consistency grid as a shareable PNG card (1080x1080).
 * Mirrors the on-screen widget: logo, totals, streak, and the 12-week grid.
 */
export async function renderProgressShareImage(input: ShareImageInput): Promise<File> {
  const { data, total, streak, days, url } = input
  const palette = isDark() ? PALETTE.dark : PALETTE.light
  const max = Math.max(1, ...data.map((d) => d.count))
  const levels = [
    palette.line,
    emberAlpha(palette.ember, 0.2),
    emberAlpha(palette.ember, 0.4),
    emberAlpha(palette.ember, 0.7),
    palette.ember,
  ]

  try {
    await document.fonts?.ready
  } catch {
    // fonts are best-effort; system fallbacks still render
  }

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available on this device.')

  const fontFamily = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif'

  // Background
  ctx.fillStyle = palette.bg
  ctx.fillRect(0, 0, W, H)

  // Subtle top accent bar
  ctx.fillStyle = palette.ember
  ctx.fillRect(PAD, 0, 120, 6)

  // Header: logo + wordmark, right label
  let y = 64
  const logo = await loadImage('/buddie-logo.png')
  if (logo) {
    const size = 56
    ctx.save()
    roundRect(ctx, PAD, y, size, size, size * 0.22)
    ctx.clip()
    ctx.drawImage(logo, PAD, y, size, size)
    ctx.restore()
  }
  ctx.fillStyle = palette.ink
  ctx.font = `600 32px ${fontFamily}`
  ctx.textBaseline = 'middle'
  ctx.fillText('Buddie', PAD + 72, y + 29)

  ctx.fillStyle = palette.muted
  ctx.font = `600 15px ${fontFamily}`
  ctx.textAlign = 'right'
  ctx.fillText('MY PROGRESS', W - PAD, y + 29)
  ctx.textAlign = 'left'

  y += 56 + 56

  // Totals
  ctx.fillStyle = palette.ink
  ctx.font = `700 92px ${fontFamily}`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(String(total), PAD, y + 76)

  ctx.fillStyle = palette.muted
  ctx.font = `500 22px ${fontFamily}`
  ctx.fillText(`${total === 1 ? 'action' : 'actions'} in the last ${days} days`, PAD, y + 118)

  // Streak pill on the right
  const streakLabel = streak > 0 ? `${streak}-day streak` : 'Start a streak today'
  ctx.font = `600 20px ${fontFamily}`
  const pillTextWidth = ctx.measureText(streakLabel).width
  const pillW = pillTextWidth + 56
  const pillH = 46
  const pillX = W - PAD - pillW
  const pillY = y + 56
  ctx.fillStyle = palette.card
  roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2)
  ctx.fill()
  ctx.fillStyle = palette.ember
  ctx.beginPath()
  ctx.arc(pillX + 26, pillY + pillH / 2, 5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = palette.ink
  ctx.textBaseline = 'middle'
  ctx.fillText(streakLabel, pillX + 40, pillY + pillH / 2 + 1)
  ctx.textBaseline = 'alphabetic'

  y += 170

  // Grid card
  const gridW = COLS * CELL + (COLS - 1) * GAP
  const gridH = ROWS * CELL + (ROWS - 1) * GAP
  const cardW = gridW + CARD_PAD * 2
  const cardH = gridH + CARD_PAD * 2
  const cardX = (W - cardW) / 2
  const cardY = y + 20

  ctx.fillStyle = palette.card
  roundRect(ctx, cardX, cardY, cardW, cardH, 28)
  ctx.fill()
  ctx.strokeStyle = palette.line
  ctx.lineWidth = 2
  ctx.stroke()

  const gridX = cardX + CARD_PAD
  const gridY = cardY + CARD_PAD

  const weeks: ProgressDay[][] = []
  for (let i = 0; i < data.length; i += 7) weeks.push(data.slice(i, i + 7))

  weeks.slice(0, COLS).forEach((week, col) => {
    week.slice(0, ROWS).forEach((day, row) => {
      const level = levelFor(day.count, max)
      ctx.fillStyle = levels[level]
      roundRect(ctx, gridX + col * (CELL + GAP), gridY + row * (CELL + GAP), CELL, CELL, 10)
      ctx.fill()
    })
  })

  // Legend under the card
  const legendY = cardY + cardH + 36
  ctx.fillStyle = palette.muted
  ctx.font = `500 16px ${fontFamily}`
  ctx.textBaseline = 'middle'
  ctx.fillText('Less', PAD, legendY)

  const legendCell = 18
  const legendGap = 6
  const legendW = 5 * legendCell + 4 * legendGap
  const legendX = W - PAD - legendW
  levels.forEach((color, i) => {
    ctx.fillStyle = color
    roundRect(ctx, legendX + i * (legendCell + legendGap), legendY - legendCell / 2, legendCell, legendCell, 5)
    ctx.fill()
  })
  ctx.fillStyle = palette.muted
  ctx.textAlign = 'right'
  ctx.fillText('More', legendX - 12, legendY)
  ctx.textAlign = 'left'

  // Footer
  ctx.fillStyle = palette.muted
  ctx.font = `500 17px ${fontFamily}`
  const footerY = H - PAD + 4
  ctx.fillText('Track your day with Buddie', PAD, footerY)
  ctx.textAlign = 'right'
  ctx.fillStyle = palette.ember
  ctx.fillText(url.replace(/^https?:\/\//, ''), W - PAD, footerY)
  ctx.textAlign = 'left'

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Could not create the share image.')

  return new File([blob], 'buddie-progress.png', { type: 'image/png' })
}

/** Trigger a browser download for the generated share image. */
export function downloadFile(file: File) {
  const objectUrl = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000)
}
