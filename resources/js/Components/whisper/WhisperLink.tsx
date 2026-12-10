import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Bell, Check, Copy, Eye, Inbox, Lightbulb, Loader2, MessageCircleHeart, Send, Share2, Shuffle, VenetianMask, X } from 'lucide-react';
import { Glyph } from '../icons/Glyph';
import { FloatGlyph } from '../motion/Motion';
import { preloadShareImage, shareLink } from './shareCard';
import { LINK_HINT_IDEAS, LINK_IDEAS } from './whispers';

/**
 * Personal whisper link page (giftnify.app/w/name). The owner's question
 * arrives as a chat bubble; you answer as a masked sender, add up to two
 * hints, and whisper it. Framework-free; keep both copies identical:
 *   resources/js/Components/whisper/WhisperLink.tsx
 *   src/components/giftnify/whisper/WhisperLink.tsx
 */

export interface LinkProfile { username: string; first_name: string; initial: string; prompt: string; count: number; open: boolean }
export type LinkSendResult = { ok: true; count?: number; claimToken?: string | null } | { ok: false; error: string; needsAccount?: boolean };

/* Whispers sent before signing up. Signing up claims them, so the sender hears how it landed. */
const CLAIMS = 'giftnify.whisperClaims';
export function storeClaim(token: string, username: string) {
  try {
    const all = JSON.parse(localStorage.getItem(CLAIMS) || '[]');
    const list = Array.isArray(all) ? all : [];
    list.push({ t: token, u: username });
    localStorage.setItem(CLAIMS, JSON.stringify(list.slice(-20)));
  } catch { /* fine */ }
}
export function pendingClaims(): { t: string; u: string }[] {
  try { const a = JSON.parse(localStorage.getItem(CLAIMS) || '[]'); return Array.isArray(a) ? a.filter((x) => x && typeof x.t === 'string') : []; } catch { return []; }
}
/** Call once signed in. Returns the usernames whose whispers are now yours. */
export async function claimPending(post: (tokens: string[]) => Promise<unknown>): Promise<string[]> {
  const list = pendingClaims();
  if (!list.length) return [];
  try {
    await post(list.map((x) => x.t));
    localStorage.removeItem(CLAIMS);
    return [...new Set(list.map((x) => x.u))];
  } catch { return []; }
}

interface Props {
  profile: LinkProfile;
  isOwner: boolean;
  signedIn: boolean;
  send: (input: { message: string; hints: string[]; prompt: string }) => Promise<LinkSendResult>;
  /** Sign-up page that returns here. */
  signUpHref: string;
  /** Where "get your own link" goes. */
  ownHref: string;
  linkUrl: string;
  logo?: ReactNode;
  termsHref?: string;
  privacyHref?: string;
  /** Attach whispers sent before signing up. */
  claim?: (tokens: string[]) => Promise<unknown>;
  /** Shown on the "sent" screen (the website puts the install-the-app invitation here). */
  afterSent?: ReactNode;
  /** The link's preview picture, attached when sharing. Defaults to /og/w/{username}.jpg on the link's site. */
  imageUrl?: string;
}

const DRAFT = 'giftnify.linkDraft';
const MAX = 600;

export function WhisperLink({ profile, isOwner, signedIn, send, signUpHref, ownHref, linkUrl, logo, termsHref = '/terms', privacyHref = '/privacy', claim, imageUrl, afterSent }: Props) {
  const reduce = useReducedMotion();
  const [message, setMessage] = useState('');
  const [hints, setHints] = useState<string[]>(['', '']);
  const [showHints, setShowHints] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [sentAsGuest, setSentAsGuest] = useState(false);
  const [count, setCount] = useState(profile.count);
  const [copied, setCopied] = useState(false);
  const [spin, setSpin] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const canWrite = profile.open && !isOwner;
  const hintCount = hints.filter((h) => h.trim()).length;

  // Signed up after whispering: the whispers are theirs now.
  useEffect(() => {
    if (!signedIn || !claim) return;
    claimPending(claim).then((names) => {
      if (names.length) setNote(`Your whisper${names.length > 1 ? 's are' : ' is'} linked to you now. We'll tell you the moment ${names.length > 1 ? 'they react' : '@' + names[0] + ' reacts'}.`);
    });
  }, [signedIn, claim]);

  // Came back from signing up: the message they typed is waiting.
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
      if (d && d.u === profile.username) {
        setMessage(String(d.m || '').slice(0, MAX));
        if (Array.isArray(d.h) && d.h.some((x: string) => x)) { setHints([d.h[0] || '', d.h[1] || '']); setShowHints(true); }
        if (signedIn) { localStorage.removeItem(DRAFT); setNote('Your whisper is ready. Tap send.'); }
      }
    } catch { /* fine */ }
  }, [profile.username, signedIn]);

  const inspire = () => {
    let next = message;
    for (let i = 0; i < 6 && next === message; i++) next = LINK_IDEAS[Math.floor(Math.random() * LINK_IDEAS.length)];
    setMessage(next);
    setSpin((n) => n + 1);
    box.current?.focus();
  };

  const keepDraft = (m: string) => { try { localStorage.setItem(DRAFT, JSON.stringify({ u: profile.username, m, h: hints })); } catch { /* fine */ } };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = message.trim();
    if (m.length < 2 || busy) return;
    setError(null);
    setBusy(true);
    try {
      const r = await send({ message: m, hints: hints.map((h) => h.trim()).filter(Boolean), prompt: profile.prompt });
      if (r.ok) {
        if (r.claimToken) storeClaim(r.claimToken, profile.username);
        setSentAsGuest(!signedIn);
        setSent(true);
        if (r.count) setCount(r.count);
        setMessage(''); setHints(['', '']); setShowHints(false); setNote(null);
        return;
      }
      if (r.needsAccount) { keepDraft(m); window.location.href = signUpHref; return; }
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
  const picture = imageUrl ?? `${originOf(linkUrl)}/og/w/${profile.username}.jpg`;
  useEffect(() => { if (isOwner) preloadShareImage(picture, `giftnify-${profile.username}.jpg`); }, [isOwner, picture, profile.username]);
  const share = () => shareLink({ text: `${profile.prompt} 🤫`, url: linkUrl, image: picture });

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#1A0612] text-white">
      {/* Stage lighting */}
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-[-12rem] size-[34rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(229,0,125,0.55),transparent)]" />
      <span aria-hidden className="pointer-events-none absolute -bottom-40 -right-24 size-[26rem] rounded-full bg-[radial-gradient(closest-side,rgba(255,210,122,0.18),transparent)]" />
      <span aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />
      <FloatGlyph name="heart" size={34} className="pointer-events-none absolute left-5 top-28 opacity-70" />
      <FloatGlyph name="sparkle" size={30} delay={1.2} className="pointer-events-none absolute right-6 top-40 opacity-80" />

      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-md flex-col px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-[max(env(safe-area-inset-top),18px)]">
        {logo && <div className="flex h-10 items-center justify-center">{logo}</div>}

        {/* Who you're whispering */}
        <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 flex flex-col items-center text-center">
          <span className="relative">
            <span aria-hidden className="absolute -inset-1.5 rounded-full bg-[conic-gradient(from_200deg,#FFD27A,#FF5DAA,#8B6CFF,#FFD27A)] opacity-90" />
            <span className="relative grid size-20 place-items-center rounded-full bg-[#2A0B1F] font-display text-3xl font-extrabold ring-4 ring-[#1A0612]">{profile.initial}</span>
            <span className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full bg-white shadow-lg ring-2 ring-[#1A0612]"><Glyph name="whisper" size={20} /></span>
          </span>
          <p className="mt-3 text-sm font-bold text-white/70">giftnify.app/w/<span className="text-white">{profile.username}</span></p>
        </motion.div>

        <AnimatePresence mode="wait">
          {sent ? (
            <motion.div key="sent" initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col pt-8 text-center">
              <motion.div initial={reduce ? false : { scale: 0.6, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 240, damping: 16 }}
                className="mx-auto grid size-28 place-items-center rounded-[2rem] bg-gradient-to-br from-[#FFD27A] to-[#FF9A3D] shadow-[0_20px_60px_rgba(255,170,60,0.35)]">
                <VenetianMask className="size-14 text-[#2A0B1F]" aria-hidden />
              </motion.div>
              <h1 className="mt-7 font-display text-[2.4rem] font-extrabold leading-none">Whispered. 🤫</h1>
              {sentAsGuest ? (
                <>
                  <p className="mx-auto mt-3 max-w-xs text-white/80">Any second now, {profile.first_name} opens it… and starts wondering who you are.</p>
                  {/* Curiosity: they'll want to see what happens next */}
                  <div className="mt-7 rounded-[1.6rem] bg-gradient-to-br from-[#FFD27A] via-[#FF5DAA] to-[#8B6CFF] p-[1.5px] text-left">
                    <div className="rounded-[1.5rem] bg-[#26091B] p-5">
                      <p className="font-display text-xl font-extrabold leading-tight">Will {profile.first_name} guess it was you?</p>
                      <p className="mt-1 text-sm text-white/70">Only you can find out. Create your free account and we'll show you:</p>
                      <ul className="mt-3.5 grid gap-2.5 text-sm font-bold">
                        <li className="flex items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.08]"><Eye className="size-4 text-[#FFD27A]" aria-hidden /></span>The moment {profile.first_name} reads it</li>
                        <li className="flex items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.08]"><MessageCircleHeart className="size-4 text-[#FF8FC6]" aria-hidden /></span>Their reaction and reply</li>
                        <li className="flex items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.08]"><Bell className="size-4 text-[#B9A6FF]" aria-hidden /></span>Whether they guessed you, or paid to unmask you</li>
                      </ul>
                      <a href={signUpHref} className="group mt-5 flex h-14 items-center justify-between rounded-2xl bg-gradient-to-r from-[#FFD27A] to-[#FF9A3D] pl-5 pr-2 text-[#2A0B1F]">
                        <span className="font-display text-base font-extrabold">See {profile.first_name}'s reaction</span>
                        <span className="grid size-10 place-items-center rounded-xl bg-[#2A0B1F] text-[#FFD27A]"><ArrowRight className="size-5 transition group-hover:translate-x-0.5" aria-hidden /></span>
                      </a>
                      <p className="mt-2 text-center text-xs font-semibold text-white/55">Free · 20 seconds · {profile.first_name} still won't see your name</p>
                    </div>
                  </div>
                  <div className="mt-6 text-left">
                    <p className="text-center text-sm font-bold text-white/80">Your turn: what would your friends never say to your face?</p>
                    <div className="mt-3"><OwnLink href={ownHref} /></div>
                  </div>
                  {afterSent}
                  <button type="button" onClick={() => setSent(false)} className="mt-5 text-sm font-bold text-white/60 underline-offset-4 hover:text-white hover:underline">
                    Whisper {profile.first_name} something else
                  </button>
                </>
              ) : (
                <>
                  <p className="mx-auto mt-3 max-w-xs text-white/75">{profile.first_name} gets 2 hints and 2 guesses. Miss both, and you stay a mystery, unless they pay to find out. We'll tell you how it lands.</p>
                  <div className="mt-8 grid gap-2.5">
                    <button type="button" onClick={() => setSent(false)} className="h-14 rounded-2xl bg-white/[0.08] text-base font-extrabold ring-1 ring-inset ring-white/15 transition hover:bg-white/[0.12]">
                      Whisper {profile.first_name} again
                    </button>
                    <OwnLink href={ownHref} />
                  </div>
                  {afterSent}
                </>
              )}
            </motion.div>
          ) : (
            <motion.div key="form" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col">
              {/* Their question, as a message from them */}
              <motion.div initial={reduce ? false : { opacity: 0, x: -16, scale: 0.96 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 220, damping: 20 }}
                className="mt-7 flex items-end gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FF7AB8] to-[#B4005E] text-sm font-extrabold">{profile.initial}</span>
                <div className="relative max-w-[85%] rounded-[1.4rem] rounded-bl-md bg-gradient-to-br from-[#FF4FA3] to-[#C2006A] px-5 py-3.5 shadow-[0_12px_30px_rgba(229,0,125,0.35)]">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/75">{profile.first_name} asks</p>
                  <p className="mt-0.5 font-display text-xl font-extrabold leading-snug">{profile.prompt}</p>
                </div>
              </motion.div>

              {isOwner && (
                <div className="mt-6 rounded-[1.5rem] bg-white/[0.06] p-4 ring-1 ring-inset ring-white/12">
                  <p className="font-display text-lg font-extrabold">This is your link</p>
                  <p className="mt-0.5 text-sm text-white/70">Post it on your status. Every whisper lands in your inbox.</p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button type="button" onClick={copy} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-extrabold text-[#2A0B1F]">{copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}{copied ? 'Copied' : 'Copy'}</button>
                    <button type="button" onClick={share} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-extrabold text-[#2A0B1F]"><Share2 className="size-4" aria-hidden />Share</button>
                    <a href={ownHref} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#FFD27A] text-sm font-extrabold text-[#2A0B1F]"><Inbox className="size-4" aria-hidden />Inbox</a>
                  </div>
                </div>
              )}

              {/* Your reply, masked */}
              <form onSubmit={submit} className="mt-6">
                <div className={`rounded-[1.6rem] p-[1.5px] ${message.trim() ? 'bg-gradient-to-br from-[#FFD27A] via-[#FF5DAA] to-[#8B6CFF]' : 'bg-white/15'}`}>
                  <div className="rounded-[1.5rem] bg-[#26091B]">
                    <div className="flex items-center justify-between px-4 pt-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-1 text-xs font-extrabold text-white/85">
                        <VenetianMask className="size-3.5 text-[#FFD27A]" aria-hidden /> You · hidden
                      </span>
                      <span className="text-xs font-bold tabular-nums text-white/40">{message.length}/{MAX}</span>
                    </div>
                    <label htmlFor="gn-link-msg" className="sr-only">Your anonymous whisper</label>
                    <textarea
                      id="gn-link-msg"
                      ref={box}
                      value={message}
                      onChange={(e) => setMessage(e.target.value.slice(0, MAX))}
                      disabled={!canWrite}
                      placeholder={isOwner ? 'Friends type their whisper here…' : `Whisper something to ${profile.first_name}…`}
                      rows={4}
                      className="block min-h-[8.5rem] w-full resize-none bg-transparent px-4 pb-2 pt-2 text-[1.05rem] font-semibold leading-relaxed text-white outline-none placeholder:text-white/35 disabled:opacity-50"
                    />
                    <div className="flex items-center gap-2 border-t border-white/[0.08] px-3 py-2.5">
                      <motion.button key={spin} type="button" onClick={inspire} disabled={!canWrite}
                        initial={reduce || spin === 0 ? false : { rotate: -30 }} animate={{ rotate: 0 }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-3 text-xs font-extrabold text-white/90 transition hover:bg-white/[0.14] disabled:opacity-40">
                        <Shuffle className="size-3.5" aria-hidden /> Inspire me
                      </motion.button>
                      <button type="button" onClick={() => setShowHints((v) => !v)} disabled={!canWrite} aria-expanded={showHints}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-extrabold transition disabled:opacity-40 ${showHints || hintCount ? 'bg-[#FFD27A] text-[#2A0B1F]' : 'bg-white/[0.08] text-white/90 hover:bg-white/[0.14]'}`}>
                        <Lightbulb className="size-3.5" aria-hidden /> Hints {hintCount ? `${hintCount}/2` : '(optional)'}
                      </button>
                    </div>
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {showHints && canWrite && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="mt-3 rounded-[1.4rem] bg-white/[0.05] p-3.5 ring-1 ring-inset ring-white/10">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-bold text-white/85">Clues they'll get, one per guess</p>
                          <button type="button" onClick={() => setShowHints(false)} aria-label="Close hints" className="grid size-7 shrink-0 place-items-center rounded-full text-white/60 hover:bg-white/10"><X className="size-4" aria-hidden /></button>
                        </div>
                        <div className="mt-2.5 grid gap-2">
                          {[0, 1].map((i) => (
                            <label key={i} className="flex items-center gap-2.5 rounded-xl bg-white/[0.06] px-3 ring-1 ring-inset ring-white/10 focus-within:ring-[#FFD27A]">
                              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#FFD27A] text-xs font-extrabold text-[#2A0B1F]">{i + 1}</span>
                              <input value={hints[i]} maxLength={120} onChange={(e) => setHints((h) => h.map((x, j) => (j === i ? e.target.value : x)))}
                                placeholder={i === 0 ? 'e.g. We met in school.' : 'A second clue'} aria-label={`Hint ${i + 1}`}
                                className="h-11 min-w-0 flex-1 bg-transparent text-sm font-semibold text-white outline-none placeholder:text-white/35" />
                            </label>
                          ))}
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {LINK_HINT_IDEAS.slice(0, 6).map((h) => (
                            <button key={h} type="button" onClick={() => setHints((cur) => (cur[0] ? [cur[0], h] : [h, cur[1]]))}
                              className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[11px] font-bold text-white/80 hover:bg-white/[0.12]">+ {h}</button>
                          ))}
                        </div>
                        <p className="mt-2 text-xs text-white/55">{signedIn ? "No hints? We'll give them the first letter of your name, then how long it is." : 'No account needed to send. Sign up after, and we add name hints so they can play.'}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {note && <p className="mt-3 rounded-xl bg-[#FFD27A]/15 px-4 py-2.5 text-center text-sm font-bold text-[#FFD27A]">{note}</p>}
                {error && <p role="alert" className="mt-3 rounded-xl bg-[#FF5A7A]/15 px-4 py-2.5 text-center text-sm font-bold text-[#FFB3C3]">{error}</p>}

                {!profile.open ? (
                  <p className="mt-5 rounded-2xl bg-white/[0.06] p-4 text-center font-bold text-white/80">{profile.first_name} has paused whispers for now.</p>
                ) : !isOwner && (
                  <motion.button type="submit" disabled={busy || message.trim().length < 2} whileTap={{ scale: 0.97 }}
                    className="group mt-5 flex h-[3.75rem] w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#FFD27A] to-[#FF9A3D] pl-6 pr-2 text-left text-[#2A0B1F] shadow-[0_14px_36px_rgba(255,170,60,0.3)] transition disabled:opacity-50">
                    <span className="font-display text-lg font-extrabold">Whisper it anonymously</span>
                    <span className="grid size-11 place-items-center rounded-xl bg-[#2A0B1F] text-[#FFD27A] transition group-active:translate-x-0.5">
                      {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}
                    </span>
                  </motion.button>
                )}
                {!isOwner && profile.open && <p className="mt-2.5 text-center text-xs font-semibold text-white/50">{signedIn ? 'Your name is never shown unless they guess it, or unlock it.' : 'No sign-up needed. 100% anonymous.'}</p>}
              </form>

              {/* Social proof + your own link */}
              <div className="mt-auto pt-9">
                <div className="flex items-center justify-center gap-3">
                  <span className="flex -space-x-2.5" aria-hidden>
                    {['#FF5DAA', '#8B6CFF', '#FFD27A'].map((c, i) => (
                      <span key={c} className="grid size-8 place-items-center rounded-full text-xs font-extrabold text-[#2A0B1F] ring-2 ring-[#1A0612]" style={{ background: c, zIndex: 3 - i }}>?</span>
                    ))}
                  </span>
                  <p className="text-sm font-bold text-white/85">
                    {count > 0 ? <><span className="text-white">{count.toLocaleString()}</span> {count === 1 ? 'whisper' : 'whispers'} sent to {profile.first_name}</> : `Be the first to whisper ${profile.first_name}`}
                  </p>
                </div>
                {!isOwner && <div className="mt-5"><OwnLink href={ownHref} /></div>}
                <p className="mt-5 flex items-center justify-center gap-4 text-xs font-bold text-white/45">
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

function originOf(url: string): string {
  try { return new URL(url, typeof window !== 'undefined' ? window.location.href : 'https://giftnify.app').origin; } catch { return ''; }
}

function OwnLink({ href }: { href: string }) {
  return (
    <a href={href} className="group flex items-center gap-3 rounded-2xl bg-white p-2.5 pr-4 text-[#2A0B1F] shadow-[0_12px_30px_rgba(0,0,0,0.25)] transition active:scale-[0.99]">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#FFE3F1] to-[#FFF4DA]"><Glyph name="whisper" size={30} /></span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block font-display text-[15px] font-extrabold leading-tight">Get your own whisper link</span>
        <span className="block truncate text-xs font-semibold text-[#6E5A68]">Free · find out what people really think of you</span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-[#E5007D] transition group-hover:translate-x-0.5" aria-hidden />
    </a>
  );
}
