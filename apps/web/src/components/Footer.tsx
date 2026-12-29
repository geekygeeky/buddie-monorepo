import { Link } from 'react-router-dom'
import Icon from './Icon'
import { Logo } from './Nav'

type FooterLink = { label: string; href: string; internal?: boolean }
type FooterColumn = { title: string; links: FooterLink[] }

const columns: FooterColumn[] = [
  {
    title: 'Product',
    links: [
      { label: 'How it works', href: '/#product' },
      { label: 'Modules', href: '/#modules' },
      { label: 'Features', href: '/features', internal: true },
      { label: 'Pricing', href: '/#pricing' },
      { label: 'Changelog', href: '/changelog', internal: true },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/#top' },
      { label: 'Contact', href: 'mailto:hello@buddieapp.com' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy', href: '/app/privacy', internal: true },
      { label: 'Terms', href: '/#top' },
    ],
  },
]

export default function Footer() {
  return (
    <footer className="border-t border-line bg-white/60">
      <div className="mx-auto max-w-6xl px-5 py-14 md:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
              Your personal operating system. Capture anything, and never lose track of what matters.
            </p>
            <p className="mt-5 flex items-center gap-1.5 text-[12px] text-muted">
              <Icon name="spark" className="size-3.5 text-ember" />
              Made for people with too much going on.
            </p>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{col.title}</p>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    {link.internal ? (
                      <Link to={link.href} className="text-sm text-ink/70 transition-colors hover:text-ink">
                        {link.label}
                      </Link>
                    ) : (
                      <a href={link.href} className="text-sm text-ink/70 transition-colors hover:text-ink">
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-line pt-6 text-[12px] text-muted sm:flex-row sm:items-center">
          <p>(c) {new Date().getFullYear()} Buddie. All rights reserved.</p>
          <p>Cross-platform. Works wherever you do.</p>
        </div>
      </div>
    </footer>
  )
}
