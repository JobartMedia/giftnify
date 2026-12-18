import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, ChevronRight, Copy, Image as ImageIcon, Loader2, Lock, Mail, MailOpen, Pencil, Share2, Unlock } from 'lucide-react';
import { Glyph, type GlyphName } from '../icons/Glyph';
import { drawShareCard, preloadShareImage, shareImage, shareLink } from './shareCard';

/**
 * The whisper inbox: your personal link (copy, share to status, change the
 * question, pause it) and every anonymous message sent to you.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/whisper/WhisperInbox.tsx
 *   src/components/giftnify/whisper/WhisperInbox.tsx
 */

export interface InboxLink { username: string; url: string; prompt: string; open: boolean; count: number }
export interface InboxItem {
  token: string; prompt: string | null; type: string; label: string; preview: string; new: boolean;
  answered: string | null; from: string | null; guessed: boolean; paid_reveal: boolean; has_gift: boolean; at: string | null;
}

interface Props {
  link: InboxLink;
  prompts: string[];
  items: InboxItem[];
  revealPrice: string | null;
  save: (v: { prompt?: string | null; open?: boolean }) => Promise<boolean>;
  openHref: (token: string) => string;
}

function ago(iso: string | null): string {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function WhisperInbox({ link: initial, prompts, items, revealPrice, save, openHref }: Props) {
  const reduce = useReducedMotion();
  const [link, setLink] = useState(initial);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [editing, setEditing] = useState(false);
  const fresh = items.filter((i) => i.new).length;

  const update = async (v: { prompt?: string | null; open?: boolean }) => {
    const key = v.open !== undefined ? 'open' : `p:${v.prompt}`;
    setBusy(key);
    const before = link;
    setLink({ ...link, ...(v.prompt !== undefined ? { prompt: v.prompt || prompts[0] } : {}), ...(v.open !== undefined ? { open: v.open } : {}) });
    const ok = await save(v).catch(() => false);
    if (!ok) setLink(before);
    setBusy(null);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(link.url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* fine */ }
  };
  const shareText = `${link.prompt} 🤫 ${link.url}`;
  // The link's preview picture (redrawn when the question changes) goes with every share.
  const picture = (() => { try { return `${new URL(link.url).origin}/og/w/${link.username}.jpg?q=${encodeURIComponent(link.prompt).slice(0, 60)}`; } catch { return ''; } })();
  useEffect(() => { if (picture) preloadShareImage(picture, `giftnify-${link.username}.jpg`); }, [picture, link.username]);
  const share = () => shareLink({ text: `${link.prompt} 🤫`, url: link.url, image: picture || undefined });
  const story = async () => {
    setBusy('story');
    try {
      const blob = await drawShareCard({
        title: 'SEND ME ANONYMOUS WHISPERS',
        subtitle: `@${link.username}`,
        giver: null,
        anonLabel: 'Whisper',
        message: link.prompt,
        footer: link.url.replace(/^https?:\/\//, ''),
      });
      await shareImage(blob, shareText, `giftnify-${link.username}.jpg`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl">
      {/* Your link */}
      <motion.section initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(150deg,#FF5DAA_0%,#E5007D_48%,#7A1F5C_100%)] p-5 text-white shadow-[0_22px_50px_rgba(229,0,125,0.28)] sm:p-7">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-[radial-gradient(closest-side,rgba(255,210,122,0.4),transparent)]" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white/80">Your whisper link</p>
            <p className="mt-1 font-display text-2xl font-extrabold leading-tight sm:text-3xl">"{link.prompt}"</p>
          </div>
          <Glyph name="whisper" size={52} />
        </div>
        <button type="button" onClick={copy} className="relative mt-4 flex w-full items-center justify-between gap-3 rounded-2xl bg-white/15 px-4 py-3 text-left ring-1 ring-inset ring-white/25 transition hover:bg-white/20">
          <span className="truncate text-sm font-extrabold">{link.url.replace(/^https?:\/\//, '')}</span>
          {copied ? <Check className="size-5 shrink-0" aria-hidden /> : <Copy className="size-5 shrink-0" aria-hidden />}
        </button>
        <div className="relative mt-3 grid grid-cols-3 gap-2">
          <button type="button" onClick={copy} className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-white text-sm font-extrabold text-[#B4005E]">
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" onClick={story} disabled={busy === 'story'} className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-white text-sm font-extrabold text-[#B4005E] disabled:opacity-60">
            {busy === 'story' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageIcon className="size-4" aria-hidden />} Status
          </button>
          <button type="button" onClick={share} className="inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-[#14060F] text-sm font-extrabold text-white">
            <Share2 className="size-4" aria-hidden /> Share
          </button>
        </div>
        <ol className="relative mt-4 grid gap-1 text-sm text-white/85">
          <li><b>1.</b> Copy your link or tap <b>Status</b> for a picture.</li>
          <li><b>2.</b> Post it on your WhatsApp status, Instagram or Snapchat story.</li>
          <li><b>3.</b> Read anonymous messages here and guess who sent them.</li>
        </ol>
      </motion.section>

      {/* Question + on/off */}
      <section className="mt-5 rounded-[1.75rem] border border-line bg-white p-5 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <h2 className="whitespace-nowrap font-display text-lg font-extrabold text-ink">Your question</h2>
          <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-sm font-bold text-ink-soft">
            {link.open ? 'Taking whispers' : 'Paused'}
            <button type="button" role="switch" aria-checked={link.open} onClick={() => update({ open: !link.open })} disabled={busy === 'open'}
              className={`relative h-7 w-12 rounded-full transition ${link.open ? 'bg-[#E5007D]' : 'bg-line'}`}>
              <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${link.open ? 'left-[1.4rem]' : 'left-0.5'}`} />
            </button>
          </label>
        </div>
        <div className="no-scrollbar -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
          {prompts.map((p) => {
            const on = link.prompt === p;
            return (
              <button key={p} type="button" onClick={() => !on && update({ prompt: p })}
                className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-bold transition ${on ? 'bg-ink text-white' : 'bg-petal text-magenta-deep hover:bg-petal-deep'}`}>
                {busy === `p:${p}` ? <Loader2 className="inline size-4 animate-spin" aria-hidden /> : p}
              </button>
            );
          })}
        </div>
        {editing ? (
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (custom.trim()) { void update({ prompt: custom.trim() }); setEditing(false); setCustom(''); } }}>
            <input autoFocus value={custom} maxLength={120} onChange={(e) => setCustom(e.target.value)} placeholder="Write your own question" aria-label="Your own question"
              className="h-11 min-w-0 flex-1 rounded-2xl border border-line px-4 text-sm text-ink outline-none focus:border-[#E5007D]" />
            <button type="submit" className="h-11 shrink-0 rounded-2xl bg-ink px-4 text-sm font-extrabold text-white">Save</button>
          </form>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-magenta-deep hover:underline">
            <Pencil className="size-4" aria-hidden /> Write my own question
          </button>
        )}
      </section>

      {/* Messages */}
      <section className="mt-6">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-2xl font-extrabold text-ink">Messages</h2>
          {fresh > 0 && <span className="rounded-full bg-[#E5007D] px-3 py-1 text-xs font-extrabold text-white">{fresh} new</span>}
        </div>
        {revealPrice && items.length > 0 && (
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-soft"><Lock className="size-3.5" aria-hidden /> You get 2 hints to guess each sender. Still stumped? Unlock their name for {revealPrice}.</p>
        )}

        {items.length === 0 ? (
          <div className="mt-4 rounded-[1.75rem] border border-dashed border-line bg-[#FFF8FB] p-8 text-center">
            <span className="mx-auto block w-fit"><Glyph name="whisper" size={64} /></span>
            <p className="mt-3 font-display text-xl font-extrabold text-ink">No whispers yet</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-ink-soft">Post your link on your status. Messages show up here the moment someone sends one.</p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3">
            {items.map((it, i) => (
              <motion.li className="min-w-0" key={it.token} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }}>
                <a href={openHref(it.token)}
                  className={`group flex items-center gap-4 rounded-[1.5rem] border p-4 transition hover:-translate-y-0.5 hover:shadow-soft ${it.new ? 'border-transparent bg-[linear-gradient(135deg,#FFE3F1,#FFF4DA)]' : 'border-line bg-white'}`}>
                  <span className={`relative grid size-14 shrink-0 place-items-center rounded-2xl ${it.new ? 'bg-white shadow-md' : 'bg-petal'}`}>
                    <Glyph name={(it.type === 'confess' ? 'whisper' : it.type) as GlyphName} size={34} />
                    {it.new && <span className="absolute -right-1 -top-1 size-3.5 rounded-full bg-[#E5007D] ring-2 ring-white" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-xs font-bold text-ink-soft">
                      <span className="truncate">{it.prompt ? `"${it.prompt}"` : `${it.label} Whisper`}</span>
                      <span className="shrink-0">· {ago(it.at)}</span>
                    </span>
                    {it.new ? (
                      <span className="mt-1 flex items-start gap-1.5 font-display text-base font-extrabold leading-snug text-ink"><Mail className="mt-1 size-4 shrink-0 text-[#E5007D]" aria-hidden /> <span className="min-w-0">New message. Tap to open</span></span>
                    ) : (
                      <span className="mt-1 line-clamp-2 block text-[15px] font-semibold text-ink">{it.preview}</span>
                    )}
                    <span className="mt-1.5 flex flex-wrap gap-1.5">
                      {it.from ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E9F7EF] px-2 py-0.5 text-[11px] font-extrabold text-[#0B7A55]">
                          {it.paid_reveal ? <Unlock className="size-3" aria-hidden /> : <Check className="size-3" aria-hidden />} From {it.from}
                        </span>
                      ) : !it.new && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-petal px-2 py-0.5 text-[11px] font-extrabold text-magenta-deep"><MailOpen className="size-3" aria-hidden /> Still anonymous</span>
                      )}
                      {it.has_gift && <span className="rounded-full bg-[#FFF4DA] px-2 py-0.5 text-[11px] font-extrabold text-[#8A5A00]">With a gift</span>}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-soft transition group-hover:translate-x-0.5" aria-hidden />
                </a>
              </motion.li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
