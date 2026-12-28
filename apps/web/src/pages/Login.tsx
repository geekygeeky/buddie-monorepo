import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import BrandMark from '../components/BrandMark'
import { api, apiUrl } from '../lib/api'
import { Splash, useAuth } from '../lib/auth'

type Providers = {
  github: boolean
  google: boolean
  dev: boolean
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4.5" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55v-2.17c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .3.21.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4.5" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.87c2.27-2.09 3.58-5.17 3.58-8.81Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.72-4.96H1.29v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.29a12 12 0 0 0 0 10.76l3.99-3.1Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.29 6.62l3.99 3.1C6.22 6.86 8.87 4.75 12 4.75Z" />
    </svg>
  )
}

export default function Login() {
  const { user, loading, devLogin } = useAuth()
  const [providers, setProviders] = useState<Providers | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  useEffect(() => {
    const fromQuery = searchParams.get('error')
    if (fromQuery) setError(fromQuery)
  }, [searchParams])

  useEffect(() => {
    api<Providers>('/api/auth/providers')
      .then(setProviders)
      .catch(() => setProviders({ github: false, google: false, dev: false }))
  }, [])

  if (loading) return <Splash />
  if (user) return <Navigate to="/app" replace />

  function oauth(provider: 'github' | 'google') {
    window.location.href = apiUrl(`/api/auth/${provider}?next=/app`)
  }

  async function handleDevLogin() {
    setBusy(true)
    setError(null)
    try {
      await devLogin()
      navigate('/app')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* Brand panel */}
      <aside className="surface-dark dot-grid relative hidden flex-col justify-between overflow-hidden bg-ink p-10 text-paper lg:flex">
        <div className="pointer-events-none absolute -left-24 top-1/3 size-80 rounded-full bg-ember/20 blur-3xl" />
        <Link to="/" className="relative flex items-center gap-2.5">
          <BrandMark size={36} />
          <span className="text-lg font-semibold tracking-tight">Buddie</span>
        </Link>

        <div className="relative max-w-md">
          <p className="text-[13px] font-medium uppercase tracking-[0.18em] text-paper/40">Your personal operating system</p>
          <h2 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-[-0.02em]">
            Never lose track of anything{' '}
            <span className="font-serif italic font-normal text-ember">important</span> again.
          </h2>
          <p className="mt-6 text-[13.5px] leading-relaxed text-paper/55">
            Capture from anywhere. Let AI organise it. Keep your day, tasks, notes and people in one place.
          </p>
        </div>

        <p className="relative text-[11.5px] text-paper/35">Works on mobile, desktop and as an installed app.</p>
      </aside>

      {/* Form panel */}
      <main className="flex flex-col justify-center px-6 py-12 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <Link to="/" className="mb-8 inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-ink">
            <Icon name="arrow" className="size-4 rotate-180" />
            Back home
          </Link>

          <h1 className="text-[28px] font-semibold tracking-[-0.02em]">Welcome to Buddie</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">Sign in to pick up where you left off.</p>

          {error && (
            <div className="mt-5 rounded-xl border border-ember/20 bg-ember-soft px-3.5 py-2.5 text-[13px] text-ember-deep">
              {error}
            </div>
          )}

          <div className="mt-7 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => oauth('github')}
              disabled={!providers?.github}
              className="flex items-center justify-center gap-2.5 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper transition-all hover:bg-ink-soft active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <GitHubMark />
              Continue with GitHub
            </button>
            <button
              type="button"
              onClick={() => oauth('google')}
              disabled={!providers?.google}
              className="flex items-center justify-center gap-2.5 rounded-full border border-line bg-white px-5 py-3 text-sm font-semibold text-ink transition-all hover:bg-cream active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <GoogleMark />
              Continue with Google
            </button>
          </div>

          {providers && !providers.github && !providers.google && (
            <p className="mt-3 rounded-xl bg-cream px-3.5 py-2.5 text-[12px] leading-relaxed text-muted">
              OAuth isn’t configured on this server yet. Add client IDs and secrets in{' '}
              <code className="rounded bg-white px-1 py-0.5 text-[11px]">apps/api/.dev.vars</code>, then restart the worker.
            </p>
          )}

          {providers?.dev && (
            <>
              <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-[0.14em] text-muted/60">
                <span className="h-px flex-1 bg-line" />
                Local dev
                <span className="h-px flex-1 bg-line" />
              </div>
              <button
                type="button"
                onClick={handleDevLogin}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-dashed border-line px-5 py-2.5 text-[13px] font-medium text-muted transition-colors hover:border-ink/20 hover:text-ink disabled:opacity-50"
              >
                {busy ? 'Signing in…' : 'Continue as dev user'}
              </button>
            </>
          )}

          <p className="mt-8 text-center text-[11.5px] leading-relaxed text-muted/70">
            By continuing you agree to the Terms and Privacy Policy.
          </p>
        </div>
      </main>
    </div>
  )
}
