import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Logo } from '@/components/ui/Logo';
import { WORKSHOP_PHONE } from '@/lib/contact';
import { PHOTOS } from '@/lib/landing-photos';
import { CLOSE_HOUR, OPEN_HOUR } from '@/lib/time';

export const metadata: Metadata = {
  title: 'Pitstop · Car workshop in Vienna',
  description: 'Book your car service by phone or chat, 24/7. Our AI assistant answers, a colleague confirms.',
};

const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;

// The four services we really offer: the same list the AI can book (serviceEnum in the database)
const SERVICES = [
  { name: 'Oil change', text: 'Fresh oil and filter. In and out in an hour.', photo: PHOTOS.oil },
  { name: 'Tire change', text: 'Summer or winter set, mounted and balanced.', photo: PHOTOS.tires },
  { name: 'Inspection', text: 'The yearly check. Drive safe, drive legal.', photo: PHOTOS.inspection },
  { name: 'Repair', text: 'Weird noise? Warning light? We find it and fix it.', photo: PHOTOS.repair },
];

const PERKS = ['No waiting on hold', 'Answers in your language', 'Open for requests 24/7', 'Confirmed by a real human'];

const STEPS = [
  { title: 'Call or chat', text: 'Say what your car needs and when it suits you. Any time, any language.' },
  { title: 'AI finds a slot', text: 'Our assistant checks the free times live and sends your request.' },
  { title: 'We confirm', text: 'A colleague calls you back. No appointment is final without a human.' },
];

// Public landing page of the workshop (no login, see src/proxy.ts).
// Server component: plain HTML + images, no client JavaScript.
// Customers book in /chat or by phone; staff use "Staff login".
export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-950 text-white">
      {/* HERO: full-bleed photo, dark gradient so the text stays readable */}
      <section className="relative isolate overflow-hidden">
        <Image src={PHOTOS.hero.src} alt={PHOTOS.hero.alt} fill priority sizes="100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/85 to-slate-950/30" />

        <header className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-5 sm:px-6">
          {/* Logo + name = link to the home page (from further down it scrolls back to the top) */}
          <Link href="/" className="flex items-center gap-3">
            <Logo />
            <p className="text-lg font-bold tracking-tight">Pitstop</p>
          </Link>
          <nav className="ml-auto flex items-center gap-5 text-sm text-slate-300">
            <a href="#services" className="hidden hover:text-white sm:block">
              Services
            </a>
            <a href="#how" className="hidden hover:text-white sm:block">
              How it works
            </a>
            <Link href="/login" className="rounded-full px-4 py-1.5 ring-1 ring-white/30 hover:bg-white/10">
              Staff login
            </Link>
          </nav>
        </header>

        <div className="mx-auto max-w-6xl px-4 pb-20 pt-12 sm:px-6 sm:pb-28 sm:pt-20">
          <p className="inline-flex items-center gap-2 rounded-full bg-amber-400/15 px-3 py-1 text-sm font-medium text-amber-300 ring-1 ring-amber-400/30">
            <span className="size-2 animate-pulse rounded-full bg-amber-400" />
            AI assistant online 24/7
          </p>
          <h1 className="mt-5 max-w-3xl text-5xl font-black uppercase leading-[0.95] tracking-tight sm:text-7xl">
            Your car. <span className="text-amber-400">Our pit stop.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-slate-300">
            Book a service in a minute, day or night. Call or chat with our AI assistant, it finds a free slot. A
            colleague calls you back to confirm.
          </p>

          {/* The two ways to book */}
          <div className="mt-10 grid max-w-3xl gap-4 sm:grid-cols-2">
            <a
              href={WORKSHOP_PHONE.href}
              className="rounded-2xl bg-amber-400 p-6 text-slate-950 shadow-lg shadow-amber-400/20 transition hover:-translate-y-1"
            >
              <p className="text-sm font-semibold uppercase tracking-wide">📞 Call us</p>
              <p className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{WORKSHOP_PHONE.display}</p>
              <p className="mt-3 text-sm text-slate-800">
                Our AI voice assistant picks up. Already a customer? It knows your number and greets you by name.
              </p>
            </a>
            <Link
              href="/chat"
              className="rounded-2xl bg-white/10 p-6 ring-1 ring-white/20 backdrop-blur transition hover:-translate-y-1 hover:bg-white/15"
            >
              <p className="text-sm font-semibold uppercase tracking-wide text-amber-300">💬 Rather type?</p>
              <p className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">Chat to book →</p>
              <p className="mt-3 text-sm text-slate-300">Same assistant, same free times. Write in any language.</p>
            </Link>
          </div>
        </div>
      </section>

      {/* Bright strip: the promises in one line */}
      <div className="bg-amber-400 text-slate-950">
        <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-x-8 gap-y-2 px-4 py-4 text-sm font-bold uppercase tracking-wide sm:justify-between sm:px-6">
          {PERKS.map((perk) => (
            <li key={perk}>✓ {perk}</li>
          ))}
        </ul>
      </div>

      <main className="flex-1">
        <section id="services" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">Services</p>
          <h2 className="mt-2 text-4xl font-black uppercase tracking-tight">What we do</h2>
          <p className="mt-3 text-slate-400">Every appointment takes one hour and starts on the full hour.</p>
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICES.map((service) => (
              <li key={service.name} className="group overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-white/10">
                <div className="relative aspect-[4/3] overflow-hidden">
                  <Image
                    src={service.photo.src}
                    alt={service.photo.alt}
                    fill
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-5">
                  <p className="text-lg font-bold">{service.name}</p>
                  <p className="mt-1 text-sm text-slate-400">{service.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="how" className="bg-slate-900">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">How it works</p>
            <h2 className="mt-2 text-4xl font-black uppercase tracking-tight">Booked in 3 steps</h2>
            <ol className="mt-10 grid gap-8 sm:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title}>
                  <p className="text-6xl font-black text-amber-400">0{index + 1}</p>
                  <p className="mt-3 text-xl font-bold">{step.title}</p>
                  <p className="mt-1 text-slate-400">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:grid-cols-2 sm:px-6">
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tight">Opening hours</h2>
            <p className="mt-4 text-lg">
              Mon – Fri · {hour(OPEN_HOUR)}–{hour(CLOSE_HOUR)}
            </p>
            <p className="text-slate-400">Saturday and Sunday closed</p>
            <p className="mt-4 text-sm text-slate-400">The assistant takes requests 24/7, also when we are closed.</p>
          </div>
          <div className="rounded-2xl bg-amber-400 p-8 text-slate-950">
            <h2 className="text-3xl font-black uppercase tracking-tight">Ready to roll?</h2>
            <p className="mt-2 text-slate-800">Call now or chat. It takes a minute.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={WORKSHOP_PHONE.href} className="rounded-full bg-slate-950 px-5 py-2.5 font-semibold text-white">
                {WORKSHOP_PHONE.display}
              </a>
              <Link href="/chat" className="rounded-full px-5 py-2.5 font-semibold ring-2 ring-slate-950">
                Chat to book
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 sm:px-6">
          <p>Pitstop · a demo workshop for the Pitstop AI project</p>
          <p>
            Photos on Unsplash:{' '}
            {Object.values(PHOTOS)
              .map((photo) => photo.by)
              .join(', ')}
          </p>
          <Link href="/login" className="hover:text-white">
            Staff login
          </Link>
        </div>
      </footer>
    </div>
  );
}
