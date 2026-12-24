import Nav from '../components/Nav'
import Hero from '../components/Hero'
import InboxDemo from '../components/InboxDemo'
import Modules from '../components/Modules'
import Pricing from '../components/Pricing'
import Footer from '../components/Footer'
import Icon from '../components/Icon'

function CtaBand() {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-20 md:px-8 md:pb-28">
      <div className="dot-grid relative overflow-hidden rounded-[26px] bg-ink px-6 py-14 text-center text-paper sm:px-12 sm:py-16">
        <div className="pointer-events-none absolute -left-20 -top-24 size-72 rounded-full bg-ember/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -right-16 size-72 rounded-full bg-ember/15 blur-3xl" />

        <h2 className="relative mx-auto max-w-xl text-3xl font-semibold leading-[1.12] tracking-tight sm:text-4xl">
          Your next important thing is already in your{' '}
          <span className="font-serif italic font-normal text-ember">inbox</span>.
        </h2>
        <p className="relative mx-auto mt-4 max-w-md text-sm leading-relaxed text-paper/60">
          Give it somewhere to live. Start free, capture your first five things, and let Buddie sort it out.
        </p>
        <div className="relative mt-8 flex flex-wrap justify-center gap-3">
          <a
            href="/login"
            className="group inline-flex items-center gap-2 rounded-full bg-ember px-5 py-3 text-sm font-semibold text-paper transition-colors hover:bg-ember-deep"
          >
            Start free
            <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
          </a>
          <a
            href="#product"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-sm font-semibold text-paper transition-colors hover:bg-white/5"
          >
            See the AI Inbox
          </a>
        </div>
      </div>
    </section>
  )
}

export default function Landing() {
  return (
    <div className="min-h-screen">
      <Nav />
      <main>
        <Hero />
        <InboxDemo />
        <Modules />
        <Pricing />
        <CtaBand />
      </main>
      <Footer />
    </div>
  )
}
