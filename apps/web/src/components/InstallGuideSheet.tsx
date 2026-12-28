import { useEffect, useState } from 'react'
import Sheet from './Sheet'
import Icon from './Icon'
import { pushDiagnostics } from '../lib/push'
import {
  INSTALL_PLATFORMS,
  installGuide,
  screenshotFor,
  videoFor,
  type InstallPlatform,
} from '../lib/install-guide'

function detectedPlatform(): InstallPlatform {
  return pushDiagnostics().platform
}

/**
 * A screenshot slot for one step. If the file exists at the configured path
 * (see `lib/install-guide.ts`) it is shown; otherwise a dashed placeholder
 * explains exactly which file to drop in to fill the slot.
 *
 * The image is probed with `new Image()` rather than rendered hidden, because
 * a lazy image inside a `display:none` container never starts loading.
 */
function ScreenshotSlot({ platform, step }: { platform: InstallPlatform; step: number }) {
  const src = screenshotFor(platform, step)
  const [state, setState] = useState<'checking' | 'ready' | 'missing'>('checking')

  useEffect(() => {
    let cancelled = false
    setState('checking')
    const probe = new Image()
    probe.onload = () => {
      if (!cancelled) setState('ready')
    }
    probe.onerror = () => {
      if (!cancelled) setState('missing')
    }
    probe.src = src
    return () => {
      cancelled = true
    }
  }, [src])

  const filename = src.split('/').pop() ?? src

  if (state === 'missing') {
    return (
      <div className="mt-2.5 flex items-center gap-2.5 rounded-xl border border-dashed border-line bg-cream/60 px-3 py-2.5">
        <Icon name="upload" className="size-4 shrink-0 text-muted" />
        <p className="text-[11.5px] leading-relaxed text-muted">
          Step {step} screenshot slot · add{' '}
          <code className="rounded bg-white px-1 py-0.5 text-[10.5px] text-ink/80">{filename}</code>
        </p>
      </div>
    )
  }

  if (state === 'checking') {
    return <div className="mt-2.5 h-24 animate-pulse rounded-xl border border-line bg-cream" aria-hidden="true" />
  }

  return (
    <img
      src={src}
      alt={`Step ${step} of installing Buddie on ${platform}`}
      className="mt-2.5 w-full rounded-xl border border-line"
    />
  )
}

/**
 * The optional walkthrough video. Rendered immediately with `preload="metadata"`
 * so the browser reports whether the file exists; on error we swap in the
 * placeholder explaining which file to add.
 */
function VideoSlot({ platform }: { platform: InstallPlatform }) {
  const src = videoFor(platform)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    setMissing(false)
  }, [src])

  const filename = src.split('/').pop() ?? src

  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-muted">Walkthrough video</p>
      {missing ? (
        <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-dashed border-line bg-cream/60 px-3 py-3">
          <Icon name="upload" className="size-4 shrink-0 text-muted" />
          <p className="text-[11.5px] leading-relaxed text-muted">
            Video slot · add <code className="rounded bg-white px-1 py-0.5 text-[10.5px] text-ink/80">{filename}</code>
          </p>
        </div>
      ) : (
        <video
          src={src}
          controls
          playsInline
          preload="metadata"
          className="mt-2 w-full rounded-xl border border-line bg-black"
          onError={() => setMissing(true)}
        />
      )}
    </div>
  )
}

type InstallGuideSheetProps = {
  open: boolean
  onClose: () => void
  installed: boolean
}

/**
 * Step-by-step instructions for installing Buddie as an app on iPhone/iPad,
 * Android and desktop. Opened from the info button on Settings → Install Buddie.
 */
export default function InstallGuideSheet({ open, onClose, installed }: InstallGuideSheetProps) {
  const [platform, setPlatform] = useState<InstallPlatform>(() => detectedPlatform())

  // When reopened, start on the device the user is actually on.
  useEffect(() => {
    if (open) setPlatform(detectedPlatform())
  }, [open])

  const guide = installGuide(platform)

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Install Buddie as an app"
      description="Add Buddie to your home screen or desktop. It opens full-screen and works offline."
    >
      <div
        role="tablist"
        aria-label="Device"
        className="flex items-center gap-1 rounded-2xl border border-line bg-cream p-1"
      >
        {INSTALL_PLATFORMS.map((value) => {
          const active = platform === value
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPlatform(value)}
              className={`flex-1 rounded-xl px-3 py-2 text-[12px] font-medium transition-colors ${
                active ? 'bg-paper text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              {installGuide(value).label}
            </button>
          )
        })}
      </div>

      <p className="mt-4 text-[12.5px] leading-relaxed text-muted">{guide.intro}</p>

      {installed && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-cream px-3.5 py-2.5">
          <Icon name="check" className="size-4 shrink-0 text-moss" />
          <p className="text-[12px] leading-relaxed text-ink/75">
            Buddie is already installed on this device. The steps below are for your other devices.
          </p>
        </div>
      )}

      <ol className="mt-4 space-y-4">
        {guide.steps.map((step, index) => (
          <li key={step}>
            <div className="flex gap-2.5">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-cream text-[11px] font-semibold text-ink">
                {index + 1}
              </span>
              <span className="text-[13px] leading-relaxed text-ink/80">{step}</span>
            </div>
            <div className="pl-7.5">
              <ScreenshotSlot platform={platform} step={index + 1} />
            </div>
          </li>
        ))}
      </ol>

      {guide.notes.length > 0 && (
        <div className="mt-5 rounded-xl border border-line bg-cream px-3.5 py-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-widest text-muted">Good to know</p>
          <ul className="mt-1.5 space-y-1.5">
            {guide.notes.map((note) => (
              <li key={note} className="flex gap-2 text-[12px] leading-relaxed text-ink/75">
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted" />
                {note}
              </li>
            ))}
          </ul>
        </div>
      )}

      <VideoSlot platform={platform} />

      <button
        type="button"
        onClick={onClose}
        className="mt-5 w-full rounded-full bg-ink px-4 py-3 text-[13px] font-semibold text-paper active:scale-[0.99]"
      >
        Got it
      </button>
    </Sheet>
  )
}
