import React from 'react';
import { ArrowRight, Eye, HelpCircle, Lock, PenLine, ShieldCheck } from 'lucide-react';
import { WHISPERS, HERO_PHOTO, type WhisperType } from './whispers';
import { Photo } from './WhisperComposer';

/**
 * The Whisper landing page: what it is, the types, how it works.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/whisper/WhisperHub.tsx
 *   src/components/giftnify/whisper/WhisperHub.tsx
 */
export function WhisperHub({ hrefFor, demoHref }: { hrefFor: (t: WhisperType) => string; demoHref: string }) {
  return (
    <div className="mx-auto max-w-6xl pb-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[2rem] bg-plum text-white">
        <Photo id={HERO_PHOTO} alt="A young woman in Lagos smiling at a message on her phone" className="absolute inset-0 size-full" eager sizes="(min-width: 1152px) 1152px, 100vw" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#2A0B1F] via-[#2A0B1F]/75 to-[#2A0B1F]/5 md:bg-gradient-to-r md:from-[#2A0B1F] md:via-[#2A0B1F]/80 md:to-transparent" />
        <div className="relative px-5 pb-8 pt-56 sm:px-10 sm:pt-72 md:max-w-xl md:py-20">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wide backdrop-blur">🤫 Whisper</p>
          <h1 className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Say it anonymously. Let them guess.</h1>
          <p className="mt-3 text-white/80">Send a secret message: a crush, a sorry, a birthday wish. They read it, then get hints and 3 guesses to find out it's you. Adding a gift is optional.</p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <a href="#types" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 font-extrabold text-white shadow-glow">Send a whisper <ArrowRight className="size-5" aria-hidden /></a>
            <a href={demoHref} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-white/15 px-6 font-extrabold text-white ring-1 ring-inset ring-white/25 backdrop-blur">Try receiving one</a>
          </div>
        </div>
      </section>

      {/* Types */}
      <section id="types" className="scroll-mt-24 pt-10" aria-labelledby="types-title">
        <h2 id="types-title" className="font-display text-2xl font-extrabold text-ink md:text-3xl">What do you want to whisper?</h2>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {WHISPERS.map((w) => (
            <li key={w.id} className="min-w-0">
              <a href={hrefFor(w.id)} className="group block overflow-hidden rounded-[1.5rem] border border-line bg-white shadow-soft transition hover:-translate-y-0.5 hover:border-[#E5007D]/30">
                <span className="relative block aspect-[4/3] overflow-hidden bg-petal">
                  <Photo id={w.photo} alt={w.photoAlt} className="size-full transition duration-500 group-hover:scale-105" sizes="(min-width: 1024px) 280px, 50vw" />
                  <span className="absolute left-2.5 top-2.5 grid size-10 place-items-center rounded-full bg-white/90 text-xl shadow" aria-hidden>{w.emoji}</span>
                </span>
                <span className="block p-3.5 sm:p-4">
                  <span className="block font-display text-base font-extrabold text-ink sm:text-lg">{w.label}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs text-ink-soft sm:text-sm">{w.tagline}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section className="pt-12" aria-labelledby="how-title">
        <h2 id="how-title" className="font-display text-2xl font-extrabold text-ink md:text-3xl">How it works</h2>
        <ol className="mt-5 grid gap-3 md:grid-cols-3">
          {[
            { icon: PenLine, t: 'Write it', d: 'Pick a type, start from our words or write your own, and add up to 3 hints, like "lives close to your street".' },
            { icon: HelpCircle, t: 'They guess', d: 'They read your whisper, then get 3 guesses. Every wrong guess unlocks your next hint.' },
            { icon: Eye, t: 'You find out', d: 'See if they guessed you and how they answered. Choose to show your name only if they say yes.' },
          ].map((s, i) => (
            <li key={s.t} className="flex gap-4 rounded-[1.5rem] border border-line bg-white p-5">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-petal text-[#E5007D]"><s.icon className="size-6" aria-hidden /></span>
              <span>
                <span className="block text-xs font-extrabold uppercase tracking-wide text-[#B4005E]">Step {i + 1}</span>
                <span className="mt-0.5 block font-display text-lg font-extrabold text-ink">{s.t}</span>
                <span className="mt-1 block text-sm text-ink-soft">{s.d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Kind by design */}
      <section className="mt-10 flex flex-col gap-4 rounded-[1.75rem] bg-petal p-6 sm:flex-row sm:items-center">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-[#0B7A55]"><ShieldCheck className="size-7" aria-hidden /></span>
        <div>
          <p className="font-display text-lg font-extrabold text-ink">Anonymous, but kind by design</p>
          <p className="mt-1 text-sm text-ink-soft">Anyone can tap "Please stop" and you can never whisper them again. Hints can't contain your name. You can send one whisper to a person at a time, until they answer. <Lock className="inline size-3.5" aria-hidden /> We never show who you are unless they guess you, or you choose to.</p>
        </div>
      </section>
    </div>
  );
}
