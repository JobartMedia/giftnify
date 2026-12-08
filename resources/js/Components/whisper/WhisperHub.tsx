import React from 'react';
import { ArrowRight, Eye, HelpCircle, Lock, PenLine, ShieldCheck } from 'lucide-react';
import { WHISPERS, HERO_PHOTO, type WhisperType } from './whispers';
import { Photo } from './WhisperComposer';
import { motion, useReducedMotion } from 'motion/react';
import { Glyph } from '../icons/Glyph';
import { Reveal, Stagger, StaggerItem, WhisperBubbles } from '../motion/Motion';

const BUBBLES = [
  { text: "I can't stop thinking about you", icon: 'crush' },
  { text: "I'm sorry. Can we talk?", icon: 'sorry' },
  { text: 'Happy birthday! Guess who?', icon: 'birthday' },
  { text: 'Thank you for that day', icon: 'thanks' },
  { text: 'I miss our gist', icon: 'missyou' },
  { text: "You've got this", icon: 'encourage' },
] as const;

/**
 * The Whisper landing page: what it is, the types, how it works.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/whisper/WhisperHub.tsx
 *   src/components/giftnify/whisper/WhisperHub.tsx
 */
export function WhisperHub({ hrefFor, demoHref, linkHref }: { hrefFor: (t: WhisperType) => string; demoHref: string; linkHref?: string }) {
  const reduce = useReducedMotion();
  const rise = (d: number) => (reduce ? {} : { initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.6, delay: d, ease: [0.22, 1, 0.36, 1] as const } });
  return (
    <div className="mx-auto max-w-6xl pb-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[2rem] bg-plum text-white">
        <Photo id={HERO_PHOTO} alt="Giftnify Whisper: an open mystery gift glowing with anonymous messages" className="absolute inset-0 size-full object-[72%_50%]" eager sizes="(min-width: 1152px) 1152px, 100vw" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#2A0B1F] via-[#2A0B1F]/75 to-[#2A0B1F]/5 md:bg-gradient-to-r md:from-[#2A0B1F] md:via-[#2A0B1F]/80 md:to-transparent" />
        <WhisperBubbles lines={[...BUBBLES]} className="absolute right-4 top-5 sm:right-8 sm:top-8 md:right-10 md:top-auto md:bottom-10" />
        <div className="relative px-5 pb-8 pt-60 sm:px-10 sm:pt-72 md:max-w-xl md:py-20">
          <motion.p {...rise(0)} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 py-1 pl-1 pr-3 text-xs font-extrabold uppercase tracking-wide backdrop-blur"><span className="grid size-6 place-items-center rounded-full bg-white"><Glyph name="whisper" size={16} /></span> Whisper</motion.p>
          <motion.h1 {...rise(0.08)} className="mt-3 font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl">Say it anonymously. <span className="bg-gradient-to-r from-[#FFC2DE] to-[#FFD27A] bg-clip-text text-transparent">Let them guess.</span></motion.h1>
          <motion.p {...rise(0.16)} className="mt-3 text-white/80">Send a secret message: a crush, a sorry, a birthday wish. They read it, then get hints and 2 guesses to find out it's you. Adding a gift is optional.</motion.p>
          <motion.div {...rise(0.24)} className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <a href="#types" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 font-extrabold text-white shadow-glow">Send a whisper <ArrowRight className="size-5" aria-hidden /></a>
            <a href={demoHref} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-white/15 px-6 font-extrabold text-white ring-1 ring-inset ring-white/25 backdrop-blur">Try receiving one</a>
          </motion.div>
        </div>
      </section>

      {/* Your own anonymous link (like NGL) */}
      {linkHref && (
        <Reveal as="section" className="mt-6">
          <a href={linkHref} className="group relative flex items-center gap-4 overflow-hidden rounded-[1.75rem] bg-[linear-gradient(135deg,#FF5DAA_0%,#E5007D_55%,#7A1F5C_100%)] p-5 text-white shadow-glow transition hover:-translate-y-0.5 sm:p-6">
            <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-[radial-gradient(closest-side,rgba(255,210,122,0.45),transparent)]" />
            <span className="relative grid size-16 shrink-0 place-items-center rounded-2xl bg-white shadow-lg"><Glyph name="whisper" size={40} /></span>
            <span className="relative min-w-0 flex-1">
              <span className="block font-display text-xl font-extrabold leading-tight sm:text-2xl">Get your own anonymous link</span>
              <span className="mt-1 block text-sm text-white/85">Post it on your status. Friends send you secret messages, you guess who.</span>
            </span>
            <ArrowRight className="relative size-6 shrink-0 transition group-hover:translate-x-1" aria-hidden />
          </a>
        </Reveal>
      )}

      {/* Types */}
      <section id="types" className="scroll-mt-24 pt-10" aria-labelledby="types-title">
        <Reveal><h2 id="types-title" className="font-display text-2xl font-extrabold text-ink md:text-3xl">What do you want to whisper?</h2></Reveal>
        <Stagger className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {WHISPERS.map((w) => (
            <StaggerItem key={w.id} className="min-w-0">
              <a href={hrefFor(w.id)} className="group block overflow-hidden rounded-[1.5rem] border border-line bg-white shadow-soft transition duration-300 hover:-translate-y-1 hover:border-[#E5007D]/30 hover:shadow-glow active:scale-[0.98]">
                <span className="relative block aspect-[4/3] overflow-hidden bg-petal">
                  <Photo id={w.photo} alt={w.photoAlt} className="size-full transition duration-500 group-hover:scale-105" sizes="(min-width: 1024px) 280px, 50vw" />
                  <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" />
                </span>
                <span className="block p-3.5 sm:p-4">
                  <span className="block font-display text-base font-extrabold text-ink sm:text-lg">{w.label}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs text-ink-soft sm:text-sm">{w.tagline}</span>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-[#B4005E] transition-all group-hover:gap-2">Write one <ArrowRight className="size-3.5" aria-hidden /></span>
                </span>
              </a>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* How it works */}
      <section className="pt-12" aria-labelledby="how-title">
        <Reveal><h2 id="how-title" className="font-display text-2xl font-extrabold text-ink md:text-3xl">How it works</h2></Reveal>
        <Stagger as="ol" className="mt-5 grid gap-3 md:grid-cols-3">
          {[
            { icon: PenLine, t: 'Write it', d: 'Pick a type, start from our words or write your own, and add up to 2 hints, like "lives close to your street".' },
            { icon: HelpCircle, t: 'They guess', d: 'They read your whisper, then get 2 guesses. A wrong guess unlocks your second hint.' },
            { icon: Eye, t: 'You find out', d: 'See if they guessed you and how they answered. Choose to show your name only if they say yes.' },
          ].map((s, i) => (
            <StaggerItem key={s.t} className="flex gap-4 rounded-[1.5rem] border border-line bg-white p-5 shadow-soft">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-primary text-white shadow-glow"><s.icon className="size-6" aria-hidden /></span>
              <span>
                <span className="block text-xs font-extrabold uppercase tracking-wide text-[#B4005E]">Step {i + 1}</span>
                <span className="mt-0.5 block font-display text-lg font-extrabold text-ink">{s.t}</span>
                <span className="mt-1 block text-sm text-ink-soft">{s.d}</span>
              </span>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      {/* Kind by design */}
      <Reveal as="section" className="mt-10 flex flex-col gap-4 rounded-[1.75rem] bg-petal p-6 sm:flex-row sm:items-center">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white text-[#0B7A55]"><ShieldCheck className="size-7" aria-hidden /></span>
        <div>
          <p className="font-display text-lg font-extrabold text-ink">Anonymous, but kind by design</p>
          <p className="mt-1 text-sm text-ink-soft">Anyone can tap "Please stop" and you can never whisper them again. Hints can't contain your name. You can send one whisper to a person at a time, until they answer. <Lock className="inline size-3.5" aria-hidden /> We never show who you are unless they guess you, or you choose to.</p>
        </div>
      </Reveal>
    </div>
  );
}
