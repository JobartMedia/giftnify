import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown, Copy, Dices, Inbox, Loader2, Lock, Plus, Share2 } from 'lucide-react';
import { Glyph } from '../icons/Glyph';
import { LINK_HINT_IDEAS, LINK_IDEAS } from './whispers';

/**
 * Personal whisper link page, like NGL (giftnify.app/w/name): the owner's
 * question, a message box with a dice for ideas, "Send!", and a way to get
 * your own link. Framework-free; keep both copies identical:
 *   resources/js/Components/whisper/WhisperLink.tsx
 *   src/components/giftnify/whisper/WhisperLink.tsx
 */

export interface LinkProfile { username: string; first_name: string; initial: string; prompt: string; count: number; open: boolean }
export type LinkSendResult = { ok: true; count?: number } | { ok: false; error: string; needsAccount?: boolean };

interface Props {
  profile: LinkProfile;
  isOwner: boolean;
  signedIn: boolean;
  send: (input: { message: string; hints: string[]; prompt: string }) => Promise<LinkSendResult>;
  /** Sign-up page that returns here. */
  signUpHref: string;
  /** "Get your own messages!" */
  ownHref: string;
  linkUrl: string;
  logo?: ReactNode;
  termsHref?: string;
  privacyHref?: string;
}

const DRAFT = 'giftnify.linkDraft';
const MAX = 600;

export function WhisperLink({ profile, isOwner, signedIn, send, signUpHref, ownHref, linkUrl, logo, termsHref = '/terms', privacyHref = '/privacy' }: Props) {
  const reduce = useReducedMotion();
  const [message, setMessage] = useState('');
  const [hints, setHints] = useState<string[]>(['', '']);
  const [showHints, setShowHints] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [count, setCount] = useState(profile.count);
  const [copied, setCopied] = useState(false);
  const [spin, setSpin] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);

  // Came back from signing up: the message they typed is waiting.
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
      if (d && d.u === profile.username) {
        setMessage(String(d.m || '').slice(0, MAX));
        if (Array.isArray(d.h) && d.h.some((x: string) => x)) { setHints([d.h[0] || '', d.h[1] || '']); setShowHints(true); }
        if (signedIn) { localStorage.removeItem(DRAFT); setNote('Your message is ready. Tap Send!'); }
      }
    } catch { /* fine */ }
  }, [profile.username, signedIn]);

  const dice = () => {
    let next = message;
    for (let i = 0; i < 6 && next === message; i++) next = LINK_IDEAS[Math.floor(Math.random() * LINK_IDEAS.length)];
    setMessage(next);
    setSpin((n) => n + 1);
    box.current?.focus();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = message.trim();
    if (m.length < 2 || busy) return;
    setError(null);
    if (!signedIn) {
      try { localStorage.setItem(DRAFT, JSON.stringify({ u: profile.username, m, h: hints })); } catch { /* fine */ }
      window.location.href = signUpHref;
      return;
    }
    setBusy(true);
    try {
      const r = await send({ message: m, hints: hints.map((h) => h.trim()).filter(Boolean), prompt: profile.prompt });
      if (r.ok) {
        setSent(true);
        if (r.count) setCount(r.count);
        setMessage(''); setHints(['', '']); setShowHints(false); setNote(null);
        return;
      }
      if (r.needsAccount) {
        try { localStorage.setItem(DRAFT, JSON.stringify({ u: profile.username, m, h: hints })); } catch { /* fine */ }
        window.location.href = signUpHref;
        return;
      }
      setError(r.error);
    } catch {
      setError("That didn't send. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(linkUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* fine */ }
  };
  const share = async () => {
    const text = `${profile.prompt} 🤫 ${linkUrl}`;
    if (navigator.share) { try { await navigator.share({ text, url: linkUrl }); return; } catch { return; } }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[linear-gradient(165deg,#FF5DAA_0%,#E5007D_42%,#8A1C63_78%,#3A0A2B_100%)] text-white">
      <span aria-hidden className="pointer-events-none absolute -left-24 top-10 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(255,210,122,0.35),transparent)]" />
      <span aria-hidden className="pointer-events-none absolute -right-28 bottom-24 size-80 rounded-full bg-[radial-gradient(closest-side,rgba(139,108,255,0.35),transparent)]" />

      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),18px)]">
        {logo && <div className="flex h-10 items-center justify-center">{logo}</div>}

        <AnimatePresence mode="wait">
          {sent ? (
            <motion.div key="sent" initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <motion.span initial={reduce ? false : { scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}
                className="grid size-24 place-items-center rounded-full bg-white shadow-[0_20px_50px_rgba(0,0,0,0.25)]">
                <Check className="size-12 text-[#E5007D]" strokeWidth={3} aria-hidden />
              </motion.span>
              <h1 className="mt-7 font-display text-[2.6rem] font-extrabold leading-none">Sent!</h1>
              <p className="mx-auto mt-3 max-w-xs text-white/85">@{profile.username} will get 2 hints to guess it's you. If they can't, your secret is safe, unless they pay to unlock it.</p>
              <button type="button" onClick={() => setSent(false)} className="mt-8 h-14 w-full rounded-full bg-white/15 text-base font-extrabold ring-1 ring-inset ring-white/30 transition hover:bg-white/25">
                Send another
              </button>
              <GetYourOwn href={ownHref} reduce={!!reduce} />
            </motion.div>
          ) : (
            <motion.div key="form" initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col pt-6">
              {isOwner && (
                <div className="mb-4 rounded-3xl bg-white/15 p-4 ring-1 ring-inset ring-white/25 backdrop-blur">
                  <p className="text-sm font-extrabold">This is your whisper link</p>
                  <p className="mt-0.5 text-xs text-white/80">Share it on your status. Anyone can send you an anonymous message.</p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button type="button" onClick={copy} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-white text-sm font-extrabold text-[#B4005E]">{copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}{copied ? 'Copied' : 'Copy'}</button>
                    <button type="button" onClick={share} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-white text-sm font-extrabold text-[#B4005E]"><Share2 className="size-4" aria-hidden />Share</button>
                    <a href={ownHref} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-ink text-sm font-extrabold text-white"><Inbox className="size-4" aria-hidden />Inbox</a>
                  </div>
                </div>
              )}

              <form onSubmit={submit}>
                <div className="overflow-hidden rounded-[1.75rem] shadow-[0_24px_60px_rgba(42,11,31,0.35)]">
                  <div className="flex items-center gap-3 bg-white px-5 py-4 text-ink">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FF7AB8] via-[#E5007D] to-[#7A1F5C] font-display text-xl font-extrabold text-white ring-2 ring-white shadow-md">
                      {profile.initial}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-soft">@{profile.username}</p>
                      <p className="font-display text-[1.15rem] font-extrabold leading-snug">{profile.prompt}</p>
                    </div>
                  </div>
                  <div className="relative bg-white/80 backdrop-blur-xl">
                    <label htmlFor="gn-link-msg" className="sr-only">Your anonymous message</label>
                    <textarea
                      id="gn-link-msg"
                      ref={box}
                      value={message}
                      onChange={(e) => setMessage(e.target.value.slice(0, MAX))}
                      disabled={!profile.open || isOwner}
                      placeholder={isOwner ? 'Your friends type here…' : 'send me anonymous messages…'}
                      rows={5}
                      className="block min-h-[11rem] w-full resize-none bg-transparent px-5 pb-14 pt-4 text-[1.05rem] font-semibold text-ink outline-none placeholder:text-ink/40 disabled:opacity-60"
                    />
                    <motion.button
                      key={spin}
                      type="button"
                      onClick={dice}
                      disabled={!profile.open || isOwner}
                      aria-label="Give me an idea"
                      initial={reduce ? false : { rotate: -180, scale: 0.8 }}
                      animate={{ rotate: 0, scale: 1 }}
                      className="absolute bottom-3 right-3 grid size-11 place-items-center rounded-full bg-white text-[#E5007D] shadow-md ring-1 ring-black/5 transition active:scale-90 disabled:opacity-50"
                    >
                      <Dices className="size-6" aria-hidden />
                    </motion.button>
                    <span className="absolute bottom-4 left-5 text-xs font-bold tabular-nums text-ink/40">{message.length}/{MAX}</span>
                  </div>
                </div>

                <p className="mt-3 flex items-center justify-center gap-1.5 text-sm font-bold text-white/90">
                  <Lock className="size-4" aria-hidden /> anonymous whisper
                </p>

                {!isOwner && profile.open && (
                  <div className="mt-3">
                    <button type="button" onClick={() => setShowHints((v) => !v)} aria-expanded={showHints}
                      className="mx-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold text-white/85 hover:bg-white/10">
                      {showHints ? <ChevronDown className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />} Add 2 hints so they can guess (optional)
                    </button>
                    <AnimatePresence initial={false}>
                      {showHints && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                          <div className="mt-2 grid gap-2 rounded-3xl bg-black/15 p-3 ring-1 ring-inset ring-white/15">
                            {[0, 1].map((i) => (
                              <input key={i} value={hints[i]} maxLength={120} onChange={(e) => setHints((h) => h.map((x, j) => (j === i ? e.target.value : x)))}
                                placeholder={`Hint ${i + 1}${i === 0 ? ', e.g. We met in school.' : ''}`} aria-label={`Hint ${i + 1}`}
                                className="h-11 rounded-2xl bg-white/90 px-4 text-sm font-semibold text-ink outline-none placeholder:text-ink/40 focus:ring-2 focus:ring-[#FFD27A]" />
                            ))}
                            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
                              {LINK_HINT_IDEAS.map((h) => (
                                <button key={h} type="button" onClick={() => setHints((cur) => (cur[0] ? [cur[0], h] : [h, cur[1]]))}
                                  className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-inset ring-white/20">{h}</button>
                              ))}
                            </div>
                            <p className="px-1 text-xs text-white/75">Skip these and we'll add hints like the first letter of your name.</p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {note && <p className="mt-3 rounded-2xl bg-white/15 px-4 py-2.5 text-center text-sm font-bold">{note}</p>}
                {error && <p role="alert" className="mt-3 rounded-2xl bg-[#2A0B1F]/60 px-4 py-2.5 text-center text-sm font-bold text-[#FFC2DE]">{error}</p>}

                {!profile.open ? (
                  <p className="mt-5 rounded-3xl bg-black/20 p-4 text-center font-bold">@{profile.username} isn't taking whispers right now.</p>
                ) : !isOwner && (
                  <motion.button type="submit" disabled={busy || message.trim().length < 2} whileTap={{ scale: 0.97 }}
                    className="mt-5 inline-flex h-16 w-full items-center justify-center rounded-full bg-[#14060F] text-xl font-extrabold tracking-tight text-white shadow-[0_16px_36px_rgba(20,6,15,0.45)] transition disabled:opacity-60">
                    {busy ? <Loader2 className="size-6 animate-spin" aria-hidden /> : 'Send!'}
                  </motion.button>
                )}
              </form>

              <div className="mt-auto pt-8 text-center">
                <motion.p animate={reduce ? undefined : { y: [0, -3, 0] }} transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="flex items-center justify-center gap-2 text-sm font-extrabold text-white">
                  <Glyph name="whisper" size={20} />
                  {count > 0 ? `${count.toLocaleString()} ${count === 1 ? 'person has' : 'people have'} whispered @${profile.username}` : `Be the first to whisper @${profile.username}`}
                </motion.p>
                {!isOwner && <GetYourOwn href={ownHref} reduce={!!reduce} />}
                <p className="mt-5 flex items-center justify-center gap-4 text-xs font-bold text-white/70">
                  <a href={termsHref} className="hover:text-white">Terms</a>
                  <a href={privacyHref} className="hover:text-white">Privacy</a>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function GetYourOwn({ href, reduce }: { href: string; reduce: boolean }) {
  return (
    <motion.a href={href} animate={reduce ? undefined : { scale: [1, 1.03, 1] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
      className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-white text-base font-extrabold text-[#B4005E] shadow-[0_12px_30px_rgba(42,11,31,0.3)]">
      <Glyph name="sparkle" size={22} /> Get your own messages!
    </motion.a>
  );
}
