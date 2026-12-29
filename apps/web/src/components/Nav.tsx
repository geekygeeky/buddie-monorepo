import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon'
import BrandMark from './BrandMark'

const links = [
  { label: 'Product', href: '/#product' },
  { label: 'Modules', href: '/#modules' },
  { label: 'Features', href: '/features' },
  { label: 'Pricing', href: '/#pricing' },
  { label: 'Changelog', href: '/changelog' },
]

export function Logo({ className = '' }: { className?: string }) {
  return (
    <Link to="/" className={`flex items-center gap-2.5 ${className}`}>
      <BrandMark size={32} />
      <span className="text-[17px] font-semibold tracking-tight">Buddie</span>
    </Link>
  )
}

export default function Nav() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-colors ${
        scrolled ? 'border-line bg-paper/85 backdrop-blur-md' : 'border-transparent bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 md:px-8">
        <Logo />

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((link) => {
            const className = 'rounded-full px-3.5 py-2 text-sm text-muted transition-colors hover:bg-cream hover:text-ink'
            return link.href.startsWith('/#') ? (
              <a key={link.href} href={link.href} className={className}>
                {link.label}
              </a>
            ) : (
              <Link key={link.href} to={link.href} className={className}>
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link to="/login" className="rounded-full px-3.5 py-2 text-sm font-medium text-ink/80 hover:text-ink">
            Sign in
          </Link>
          <Link
            to="/login"
            className="group inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-ink-soft"
          >
            Get started
            <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="grid size-9 place-items-center rounded-full border border-line text-ink md:hidden"
          aria-label="Toggle menu"
          aria-expanded={open}
        >
          <span className="relative block h-3 w-4">
            <span
              className={`absolute inset-x-0 top-0 h-0.5 rounded bg-current transition-transform ${open ? 'translate-y-1.25 rotate-45' : ''}`}
            />
            <span
              className={`absolute inset-x-0 bottom-0 h-0.5 rounded bg-current transition-transform ${open ? '-translate-y-1.25 -rotate-45' : ''}`}
            />
          </span>
        </button>
      </div>

      {open && (
        <div className="border-t border-line bg-paper px-5 pb-5 pt-2 md:hidden">
          <nav className="flex flex-col">
            {links.map((link) => {
              const className = 'border-b border-line/70 py-3 text-sm text-ink'
              return link.href.startsWith('/#') ? (
                <a key={link.href} href={link.href} onClick={() => setOpen(false)} className={className}>
                  {link.label}
                </a>
              ) : (
                <Link key={link.href} to={link.href} onClick={() => setOpen(false)} className={className}>
                  {link.label}
                </Link>
              )
            })}
          </nav>
          <Link
            to="/login"
            onClick={() => setOpen(false)}
            className="mt-4 flex items-center justify-center gap-1.5 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-paper"
          >
            Get started
            <Icon name="arrow" className="size-4" />
          </Link>
        </div>
      )}
    </header>
  )
}
