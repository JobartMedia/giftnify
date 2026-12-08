import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ArrowUp, Check, Copy, ExternalLink, Globe, Link2, RotateCcw, ShieldCheck } from 'lucide-react';
import { Glyph, type GlyphName } from '../icons/Glyph';

/**
 * GiftGenie chat: a real AI that asks about the person, can read a public
 * profile the sender shares, and suggests gifts Giftnify can actually send.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/genie/GenieChat.tsx
 *   src/components/giftnify/genie/GenieChat.tsx
 */

export interface GenieIdea {
  title: string; why: string; kind: 'money' | 'item' | 'whisper'; item?: string | null; amount: number;
  mode: 'classic' | 'guess' | 'anonymous'; how: string; message: string; occasion: string;
}
export interface GenieReply { reply: string; quick_replies: string[]; ideas: GenieIdea[]; learned: string[]; sources: { title: string; url: string }[] }
export interface ChatTurn { role: 'user' | 'assistant'; content: string; data?: GenieReply }

interface Props {
  ready: boolean;
  currency: { code: string; symbol: string };
  send: (messages: { role: 'user' | 'assistant'; content: string }[]) => Promise<GenieReply>;
  ideaHref: (idea: GenieIdea) => string;
  go: (href: string) => void;
  storageKey?: string;
  /** Visitor without an account: they can look, but chatting needs an account. */
  locked?: { signUpHref: string; signInHref: string } | null;
}

const STARTERS = [
  'A birthday gift for my girlfriend, around ₦50k',
  'Something special for my mum',
  'Here is their Instagram: @',
  'Help me surprise my best friend',
];
const MODE: Record<GenieIdea['mode'], { label: string; icon: GlyphName }> = {
  classic: { label: 'They see it\'s you', icon: 'heart' },
  guess: { label: 'Guess-who game', icon: 'whisper' },
  anonymous: { label: 'Stay anonymous', icon: 'sparkle' },
};
const EASE = [0.22, 1, 0.36, 1] as const;

export function GenieChat({ ready, currency, send, ideaHref, go, storageKey = 'giftnify.genie', locked }: Props) {
  const reduce = useReducedMotion();
  const [turns, setTurns] = useState<ChatTurn[]>(() => {
    if (typeof window === 'undefined') return [];
    try { return JSON.parse(sessionStorage.getItem(storageKey) || '[]'); } catch { return []; }
  });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(turns.slice(-30))); } catch { /* private mode */ }
    if (turns.length) end.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' });
  }, [turns, storageKey, reduce]);

  const lastUser = [...turns].reverse().find((t) => t.role === 'user')?.content ?? '';
  const searching = /(https?:\/\/|www\.|@[A-Za-z0-9_.]{2,}|instagram|tiktok|linkedin|twitter|x\.com)/i.test(lastUser);
  const latest = [...turns].reverse().find((t) => t.role === 'assistant')?.data;

  const submit = async (raw?: string) => {
    const content = (raw ?? text).trim();
    if (!content || busy) return;
    if (content.endsWith('@')) { setText(content); input.current?.focus(); return; }
    const next: ChatTurn[] = [...turns, { role: 'user', content }];
    setTurns(next); setText(''); setBusy(true); setErr(null);
    try {
      const data = await send(next.map(({ role, content: c }) => ({ role, content: role === 'assistant' ? c : c })));
      setTurns((t) => [...t, { role: 'assistant', content: data.reply, data }]);
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : 'GiftGenie didn\'t answer. Try again.');
      setTurns((t) => t.slice(0, -1)); setText(content);
    } finally { setBusy(false); setTimeout(() => input.current?.focus(), 50); }
  };

  const money = (n: number) => `${currency.symbol}${Math.round(n).toLocaleString()}`;

  return (
    <div className="mx-auto flex max-w-3xl flex-col pb-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-plum px-5 pb-6 pt-7 text-white sm:px-8">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(255,79,163,0.45),transparent)]" />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 size-64 rounded-full bg-[radial-gradient(closest-side,rgba(255,210,122,0.25),transparent)]" />
        <div className="relative flex items-center gap-4">
          <GenieOrb thinking={busy} />
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#FFD27A]">GiftGenie AI</p>
            <h1 className="font-display text-2xl font-extrabold leading-tight sm:text-3xl">Tell me about them. I'll find the gift.</h1>
          </div>
        </div>
        <p className="relative mt-3 max-w-xl text-sm text-white/75">Chat like you would with a friend who's great at gifts. Share their public Instagram, TikTok or X and I'll look for what they love.</p>
        {turns.length > 0 && (
          <button type="button" onClick={() => { setTurns([]); setErr(null); }} className="relative mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-white/20">
            <RotateCcw className="size-3.5" aria-hidden /> New chat
          </button>
        )}
      </div>

      {!ready && (
        <div className="mt-4 flex items-start gap-3 rounded-3xl border border-[#F5B301]/40 bg-[#FFF8E6] p-4 text-sm text-[#7A4B00]">
          <Glyph name="hourglass" size={28} />
          <p><b>GiftGenie is waking up.</b> It will start answering as soon as an AI key is added in Admin → AI Genie.</p>
        </div>
      )}

      {/* Conversation */}
      <div className="mt-5 grid gap-4" aria-live="polite">
        {turns.length === 0 && (
          <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-3">
            <span className="mt-1 grid size-9 shrink-0 place-items-center rounded-2xl bg-petal"><Glyph name="sparkle" size={22} /></span>
            <div className="rounded-3xl rounded-tl-lg border border-line bg-white p-4 text-[15px] leading-relaxed text-ink shadow-soft">
              Hi! Who are we surprising? Tell me who they are to you, the occasion and your budget, or paste their public profile link.
              <div className="mt-3 flex flex-wrap gap-2">
                {STARTERS.map((s) => (
                  <button key={s} type="button" disabled={!ready || !!locked} onClick={() => (s.endsWith('@') ? (setText(s), input.current?.focus()) : submit(s))}
                    className="rounded-full bg-petal px-3.5 py-2 text-left text-sm font-bold text-[#B4005E] transition hover:-translate-y-0.5 hover:bg-[#FFE3F1] disabled:opacity-50">{s}</button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        <AnimatePresence initial={false}>
          {turns.map((t, i) => (
            <motion.div key={i} initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}>
              {t.role === 'user' ? (
                <div className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-line rounded-3xl rounded-tr-lg bg-ink px-4 py-3 text-[15px] leading-relaxed text-white">{t.content}</p>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <span className="mt-1 grid size-9 shrink-0 place-items-center rounded-2xl bg-petal"><Glyph name="sparkle" size={22} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-line rounded-3xl rounded-tl-lg border border-line bg-white p-4 text-[15px] leading-relaxed text-ink shadow-soft">{t.content}</p>
                    {t.data && t.data.learned.length > 0 && (
                      <div className="mt-2.5 rounded-2xl bg-[#EEF3FF] p-3.5 text-sm">
                        <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#3B5BDB]"><Globe className="size-3.5" aria-hidden /> What I picked up</p>
                        <ul className="mt-1.5 grid gap-1 text-ink">
                          {t.data.learned.map((l) => <li key={l} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-[#3B5BDB]" aria-hidden />{l}</li>)}
                        </ul>
                        {t.data.sources.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {t.data.sources.map((s) => (
                              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-[14rem] items-center gap-1 truncate rounded-full bg-white px-2.5 py-1 text-xs font-bold text-[#3B5BDB] ring-1 ring-inset ring-[#3B5BDB]/20">
                                <ExternalLink className="size-3 shrink-0" aria-hidden /><span className="truncate">{s.title}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {t.data && t.data.ideas.length > 0 && (
                      <div className="mt-3 grid gap-3">
                        {t.data.ideas.map((idea, k) => <IdeaCard key={k} idea={idea} index={k} money={money} href={ideaHref(idea)} go={go} />)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {busy && (
          <div className="flex items-center gap-3" role="status">
            <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-petal"><Glyph name="sparkle" size={22} /></span>
            <div className="inline-flex items-center gap-2 rounded-3xl rounded-tl-lg border border-line bg-white px-4 py-3 text-sm font-semibold text-ink-soft shadow-soft">
              <span className="flex gap-1" aria-hidden>
                {[0, 1, 2].map((d) => <motion.span key={d} className="size-2 rounded-full bg-[#E5007D]" animate={reduce ? undefined : { y: [0, -5, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }} />)}
              </span>
              {searching ? 'Looking at their public profile…' : 'Thinking…'}
            </div>
          </div>
        )}
        {err && <p role="alert" className="rounded-2xl bg-[#FFF1F1] px-4 py-3 text-sm font-bold text-[#A12B2B]">{err}</p>}
        <div ref={end} />
      </div>

      {/* Quick replies + composer */}
      <div className="sticky bottom-[84px] z-10 mt-5 lg:bottom-4">
        {latest && latest.quick_replies.length > 0 && !busy && (
          <div className="no-scrollbar -mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1">
            {latest.quick_replies.map((q) => (
              <button key={q} type="button" onClick={() => submit(q)} className="shrink-0 rounded-full border border-line bg-white px-3.5 py-2 text-sm font-bold text-ink shadow-soft transition hover:-translate-y-0.5 hover:border-[#E5007D]/40">{q}</button>
            ))}
          </div>
        )}
        {locked ? (
          <div className="rounded-[1.75rem] border border-line bg-white/95 p-4 text-center shadow-glow backdrop-blur">
            <p className="font-display text-lg font-extrabold text-ink">Create a free account to chat with GiftGenie</p>
            <p className="mt-1 text-sm text-ink-soft">It takes a minute. Then ask for ideas, share their profile and send in one tap.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <a href={locked.signUpHref} className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-gradient-primary px-5 text-sm font-extrabold text-white shadow-glow">Create free account</a>
              <a href={locked.signInHref} className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-line bg-white px-5 text-sm font-extrabold text-ink">I have an account</a>
            </div>
          </div>
        ) : (
        <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="flex items-end gap-2 rounded-[1.75rem] border border-line bg-white/95 p-2 shadow-glow backdrop-blur">
          <button type="button" onClick={() => { setText((v) => (v ? v + ' ' : '') + 'Their profile: https://instagram.com/'); input.current?.focus(); }}
            aria-label="Add their profile link" title="Add their public profile link"
            className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-petal hover:text-[#B4005E]"><Link2 className="size-5" aria-hidden /></button>
          <label htmlFor="genie-input" className="sr-only">Message GiftGenie</label>
          <textarea id="genie-input" ref={input} value={text} rows={1} disabled={!ready}
            onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px'; }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submit(); } }}
            placeholder={ready ? 'Tell me about them…' : 'GiftGenie is waking up…'}
            className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-1 py-2.5 text-[15px] text-ink outline-none placeholder:text-ink-soft/70" />
          <button type="submit" disabled={busy || !text.trim() || !ready} aria-label="Send"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-primary text-white shadow-glow transition active:scale-95 disabled:opacity-40"><ArrowUp className="size-5" aria-hidden /></button>
        </form>
        )}
        <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-soft"><ShieldCheck className="size-3.5 text-[#0B7A55]" aria-hidden /> GiftGenie only reads public profiles you share, just for gift ideas. Nothing is saved.</p>
      </div>
    </div>
  );
}

function IdeaCard({ idea, index, money, href, go }: { idea: GenieIdea; index: number; money: (n: number) => string; href: string; go: (h: string) => void }) {
  const reduce = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const m = MODE[idea.mode];
  const badge = idea.kind === 'whisper' ? { t: 'Whisper', g: 'whisper' as const } : idea.kind === 'item' ? { t: idea.item || 'Gift', g: 'kudos' as const } : { t: 'Mystery cash', g: 'sparkle' as const };
  return (
    <motion.article initial={reduce ? false : { opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.12 * index, duration: 0.5, ease: EASE }}
      className="overflow-hidden rounded-[1.75rem] border border-line bg-white shadow-soft">
      <div className="flex items-start gap-3 p-4 sm:p-5">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-petal"><Glyph name={badge.g} size={30} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-extrabold leading-tight text-ink">{idea.title}</h3>
            {idea.amount > 0 && <span className="rounded-full bg-[#E9F7EF] px-2.5 py-0.5 text-xs font-extrabold text-[#0B7A55]">{money(idea.amount)}</span>}
          </div>
          <p className="mt-0.5 text-xs font-bold uppercase tracking-wide text-ink-soft">{badge.t}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{idea.why}</p>
        </div>
      </div>
      {idea.how && (
        <div className="mx-4 mb-3 flex gap-2.5 rounded-2xl bg-gradient-to-br from-[#FFF0F7] to-[#FFF8E6] p-3.5 text-sm text-ink sm:mx-5">
          <Glyph name={m.icon} size={22} />
          <p><b className="block text-xs font-extrabold uppercase tracking-wide text-[#B4005E]">How to give it · {m.label}</b>{idea.how}</p>
        </div>
      )}
      {idea.message && (
        <blockquote className="mx-4 mb-3 rounded-2xl border border-dashed border-line px-3.5 py-3 text-sm italic leading-relaxed text-ink sm:mx-5">“{idea.message}”</blockquote>
      )}
      <div className="flex gap-2 border-t border-line bg-[#FFFAFC] p-3 sm:px-5">
        <button type="button" onClick={() => go(href)} className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-primary px-4 text-sm font-extrabold text-white shadow-glow transition active:scale-[0.98]">
          {idea.kind === 'whisper' ? 'Write this whisper' : 'Send this gift'} <ArrowRight className="size-4" aria-hidden />
        </button>
        {idea.message && (
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(idea.message); setCopied(true); setTimeout(() => setCopied(false), 1600); }}
            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-line bg-white px-4 text-sm font-bold text-ink" aria-label="Copy the message">
            {copied ? <Check className="size-4 text-[#0B7A55]" aria-hidden /> : <Copy className="size-4" aria-hidden />}<span className="hidden sm:inline">{copied ? 'Copied' : 'Copy message'}</span>
          </button>
        )}
      </div>
    </motion.article>
  );
}

function GenieOrb({ thinking }: { thinking: boolean }) {
  const reduce = useReducedMotion();
  return (
    <span className="relative grid size-16 shrink-0 place-items-center" aria-hidden>
      <motion.span className="absolute inset-0 rounded-[1.4rem] bg-gradient-to-br from-[#FF7AB8] via-[#E5007D] to-[#7A1F5C] shadow-glow"
        animate={reduce ? undefined : { rotate: thinking ? 360 : [0, 8, 0], scale: thinking ? [1, 1.06, 1] : 1 }}
        transition={thinking ? { rotate: { duration: 3, repeat: Infinity, ease: 'linear' }, scale: { duration: 1.2, repeat: Infinity } } : { duration: 5, repeat: Infinity, ease: 'easeInOut' }} />
      <span className="relative grid size-12 place-items-center rounded-2xl bg-white/95"><Glyph name="sparkle" size={34} /></span>
    </span>
  );
}

/** Builds the /create (or /whisper) link for an idea. */
export function ideaLink(idea: GenieIdea, currency: string, opts: { guessMode?: boolean } = {}): string {
  if (idea.kind === 'whisper') {
    const t = /sorry/i.test(idea.occasion) ? 'sorry' : /romantic|crush|love/i.test(idea.occasion) ? 'crush' : /birthday/i.test(idea.occasion) ? 'birthday' : 'thanks';
    return `/whisper/${t}`;
  }
  const q = new URLSearchParams({ type: idea.kind === 'item' ? 'item' : 'money', occasion: idea.occasion || 'Other' });
  if (idea.kind === 'item' && idea.item) q.set('item', idea.item);
  if (idea.kind === 'money' && idea.amount > 0) { q.set('amount', String(Math.round(idea.amount))); q.set('currency', currency); }
  if (idea.message) q.set('message', idea.message.slice(0, 1000));
  if (idea.mode === 'anonymous' || (idea.mode === 'guess' && opts.guessMode)) q.set('mode', idea.mode);
  return `/create?${q}`;
}
