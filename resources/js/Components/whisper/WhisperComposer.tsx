import React, { useEffect, useMemo, useState } from 'react';
import { Reveal } from '../motion/Motion';
import { drawShareCard, shareImage } from './shareCard';
import { CurrencyPicker } from '../currency/CurrencyPicker';
import { WhisperGenie, type GenieAsk, type GenieAnswer } from './WhisperGenie';
import { ArrowRight, Check, Copy, Gift, Link2, Loader2, Lock, Mail, MessageCircle, Phone, Plus, Share2, Sparkles, X } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Glyph } from '../icons/Glyph';
import { WHISPERS, HINT_IDEAS, whisperDef, fillName, suggestedGifts, whisperImage, type WhisperType } from './whispers';

/**
 * Write a whisper: who, how it reaches them, the message, hints for the
 * guessing game, optional "show my name on a yes", and an optional gift.
 * Framework-free; keep both copies identical:
 *   resources/js/Components/whisper/WhisperComposer.tsx
 *   src/components/giftnify/whisper/WhisperComposer.tsx
 */

export interface WhisperPayload {
  type: WhisperType; recipient_name: string; delivery: string; recipient_contact: string | null;
  message: string; hints: string[]; reveal_on_answer: boolean; amount: number; currency: string; level?: string;
}
export type WhisperResult =
  | { ok: true; free: boolean; link: string; delivered: boolean; redirect?: string | null }
  | { ok: false; error: string; signIn?: boolean };

interface Props {
  type: WhisperType;
  channels: string[];
  currencies: { code: string; symbol: string; name?: string; per_usd?: number; decimals?: number }[];
  defaultCurrency?: string;
  /** Where the sender is, for the currency picker (shown first). */
  detectedCurrency?: string | null;
  popularCurrencies?: string[];
  initialTo?: string;
  initialContact?: string;
  signedIn: boolean;
  signInHref: string;
  hrefFor: (t: WhisperType) => string;
  submit: (p: WhisperPayload) => Promise<WhisperResult>;
  /** Paid whispers continue at checkout. */
  onCheckout: (url: string) => void;
  myWhispersHref: string;
  /** GiftGenie AI helper; hidden when not given. */
  genie?: ((a: GenieAsk) => Promise<GenieAnswer>) | null;
  /** Shown on the "sent" screen (the website puts the install-the-app invitation here). */
  afterSent?: React.ReactNode;
}

const CHANNEL: Record<string, { icon: typeof Mail; label: string; placeholder: string; type: string }> = {
  WhatsApp: { icon: MessageCircle, label: 'WhatsApp', placeholder: 'Their WhatsApp number, e.g. 0803 555 0142', type: 'tel' },
  SMS: { icon: Phone, label: 'SMS', placeholder: 'Their phone number', type: 'tel' },
  Email: { icon: Mail, label: 'Email', placeholder: 'Their email address', type: 'email' },
  Link: { icon: Link2, label: 'I\'ll send the link', placeholder: '', type: 'text' },
};

const store = {
  get(k: string) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

export function Photo({ id, alt, className = '', eager }: { id: string; alt: string; className?: string; sizes?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span aria-hidden className={`block bg-gradient-plum ${className}`} />;
  return <img src={whisperImage(id)} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}

export function WhisperComposer({ type, channels, currencies, defaultCurrency = 'NGN', detectedCurrency, popularCurrencies = [], initialTo = '', initialContact = '', signedIn, signInHref, hrefFor, submit, onCheckout, myWhispersHref, genie, afterSent }: Props) {
  const reduceMotion = useReducedMotion();
  const def = whisperDef(type);
  const draftKey = `giftnify.whisper.${type}`;
  const usable = channels.length ? channels : ['Link'];
  const [to, setTo] = useState(initialTo);
  const [delivery, setDelivery] = useState(initialContact.includes('@') && usable.includes('Email') ? 'Email' : usable.includes('WhatsApp') ? 'WhatsApp' : usable[0]);
  const [contact, setContact] = useState(initialContact);
  const [picked, setPicked] = useState<number | 'own'>(0);
  const [message, setMessage] = useState(() => fillName(def.templates[0], initialTo));
  const [edited, setEdited] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  const [customHint, setCustomHint] = useState('');
  const [reveal, setReveal] = useState(true);
  const codes = currencies.map((c) => c.code);
  const [currency, setCurrency] = useState(codes.includes(defaultCurrency) ? defaultCurrency : codes[0] || 'NGN');
  const [amount, setAmount] = useState(0);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Extract<WhisperResult, { ok: true }> | null>(null);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Keep a draft, so signing in (or a dropped connection) doesn't lose it.
  useEffect(() => {
    const d = store.get(draftKey);
    if (d && !initialTo) {
      setTo(d.to ?? ''); setContact(d.contact ?? ''); setMessage(d.message ?? message); setEdited(true); setPicked('own');
      setHints(Array.isArray(d.hints) ? d.hints.slice(0, 2) : []); setReveal(d.reveal ?? true); setAmount(Number(d.amount) || 0);
      if (d.delivery && usable.includes(d.delivery)) setDelivery(d.delivery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  useEffect(() => {
    if (!sent) store.set(draftKey, { to, contact, message, hints, reveal, amount, delivery });
  }, [draftKey, to, contact, message, hints, reveal, amount, delivery, sent]);

  const first = to.trim().split(/\s+/)[0] || 'them';
  const symbol = currencies.find((c) => c.code === currency)?.symbol ?? '';
  const gifts = suggestedGifts(currency, def.gift, currencies.find((c) => c.code === currency)?.per_usd);
  const finalAmount = custom ? Math.max(0, Number(custom) || 0) : amount;
  const ch = CHANNEL[delivery] ?? CHANNEL.Link;

  const chooseTemplate = (i: number | 'own') => {
    setPicked(i); setEdited(false);
    setMessage(i === 'own' ? '' : fillName(def.templates[i], to));
  };
  const rename = (v: string) => {
    setTo(v);
    if (!edited && picked !== 'own') setMessage(fillName(def.templates[picked], v));
  };
  const toggleHint = (h: string) => setHints((cur) => cur.includes(h) ? cur.filter((x) => x !== h) : cur.length >= 2 ? cur : [...cur, h]);
  const addCustom = () => {
    const h = customHint.trim();
    if (h.length < 3 || hints.length >= 2 || hints.includes(h)) return;
    setHints([...hints, h.slice(0, 120)]); setCustomHint('');
  };

  const sincere = useMemo(() => {
    if (type !== 'sorry') return null;
    const t = message.toLowerCase();
    return [
      { ok: /\b(sorry|apologi[sz]e|forgive)\b/.test(t), label: 'Says sorry' },
      { ok: t.length > 0 && !/\bbut\b/.test(t), label: 'No "but…"' },
    ];
  }, [message, type]);

  const send = async () => {
    if (to.trim().length < 2) return setError('Who is it for? Add their name.');
    if (delivery !== 'Link' && contact.trim().length < 5) return setError(`Add their ${delivery === 'Email' ? 'email' : 'number'}, or choose "I'll send the link".`);
    if (message.trim().length < 3) return setError('Write your whisper first.');
    if (hints.length === 0) return setError('Pick at least one hint so they can guess who you are.');
    if (!signedIn) { window.location.href = signInHref; return; }
    setBusy(true); setError(null);
    const level = def.gift === 'sorry' && finalAmount > 0 ? (finalAmount >= gifts[2] ? 'big' : finalAmount >= gifts[1] ? 'serious' : 'small') : undefined;
    const r = await submit({
      type, recipient_name: to.trim(), delivery, recipient_contact: delivery === 'Link' ? null : contact.trim(),
      message: message.trim(), hints, reveal_on_answer: reveal, amount: finalAmount, currency, ...(level ? { level } : {}),
    });
    setBusy(false);
    if (!r.ok) { if (r.signIn) { window.location.href = signInHref; return; } setError(r.error); return; }
    store.del(draftKey);
    if (!r.free && r.redirect) { onCheckout(r.redirect); return; }
    setSent(r);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* old browsers */ }
  };

  const shareText = `I have a secret for you 🤫 Can you guess who I am? ${sent?.link ?? ''}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(sent?.link ?? ''); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* ignore */ }
  };

  if (sent) {
    return (
      <div className="mx-auto max-w-md pb-10 text-center">
        <div className="relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-[2rem]">
          <Photo id={def.photo} alt={def.photoAlt} className="absolute inset-0 size-full" sizes="448px" eager />
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#2A0B1F] via-[#2A0B1F]/40 to-transparent" />
          <motion.span initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.15 }}
            className="absolute inset-x-0 bottom-5 mx-auto grid size-24 place-items-center rounded-[1.75rem] bg-white/95 shadow-glow" aria-hidden><Glyph name="whisper" size={64} /></motion.span>
        </div>
        <h1 className="mt-6 font-display text-3xl font-extrabold text-ink">Whisper sent!</h1>
        <p className="mx-auto mt-2 max-w-sm text-ink-soft">
          {sent.delivered
            ? `${first} will get it by ${delivery}. You'll know when they read it, whether they guess you, and what they answer.`
            : `Now send ${first} the link. When they open it, they'll read your whisper and try to guess who you are.`}
        </p>
        {!sent.delivered && (
          <div className="mt-6 grid gap-2.5">
            <button type="button" disabled={sharing} onClick={async () => {
                setSharing(true);
                try {
                  const blob = await drawShareCard({ title: `${first}, someone has a secret for you`, subtitle: `An anonymous ${def.label} Whisper`, giver: null, anonLabel: 'Whisper',
                    message: 'Tap the link to read it, then try to guess who I am. You get 2 tries.', footer: 'Open your whisper on giftnify.app' });
                  await shareImage(blob, shareText, 'giftnify-whisper.png');
                } catch { window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener'); }
                finally { setSharing(false); }
              }}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 font-extrabold text-white shadow-soft disabled:opacity-70">
              {sharing ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Share2 className="size-5" aria-hidden />} Send on WhatsApp with a picture
            </button>
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-ink-soft hover:text-ink">Send the link only</a>
            <button type="button" onClick={copy} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-line bg-white px-5 font-extrabold text-ink">
              {copied ? <Check className="size-5 text-[#0B7A55]" aria-hidden /> : <Copy className="size-5" aria-hidden />} {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
        )}
        {afterSent}
        <div className="mt-4 grid gap-2.5">
          <a href={myWhispersHref} className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-ink px-5 font-extrabold text-white">See my whispers</a>
          <button type="button" onClick={() => { setSent(null); setTo(''); setContact(''); setHints([]); chooseTemplate(0); setAmount(0); setCustom(''); }}
            className="text-sm font-bold text-ink-soft hover:text-ink">Send another whisper</button>
        </div>
      </div>
    );
  }

  const card = 'rounded-[1.75rem] border border-line bg-white p-5 shadow-soft sm:p-6';
  const h2 = 'flex items-center font-display text-lg font-extrabold text-ink';
  const n = 'mr-2.5 inline-grid size-7 shrink-0 place-items-center rounded-full bg-petal text-sm font-extrabold text-[#B4005E]';
  const field = 'min-h-[52px] w-full rounded-2xl border border-line bg-white px-4 text-base text-ink outline-none transition focus:border-[#E5007D] focus:ring-4 focus:ring-[#E5007D]/10';

  return (
    <div className="mx-auto max-w-5xl pb-12">
      {/* Type banner */}
      <section className="relative overflow-hidden rounded-[2rem] bg-plum text-white">
        <Photo id={def.photo} alt={def.photoAlt} className="absolute inset-0 size-full" sizes="(min-width: 1024px) 1024px, 100vw" eager />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#2A0B1F] via-[#2A0B1F]/70 to-[#2A0B1F]/10" />
        <div className="relative px-5 pb-6 pt-28 sm:px-8 sm:pt-40">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold uppercase tracking-wide backdrop-blur">
            <Glyph name={type} size={18} /> {def.label} Whisper
          </p>
          <h1 className="mt-3 max-w-xl font-display text-3xl font-extrabold leading-tight sm:text-4xl">{def.tagline}</h1>
          <p className="mt-2 max-w-lg text-sm text-white/80">They read it, then get 2 guesses to find out it's you, with your hints. A gift is optional.</p>
        </div>
      </section>

      {/* Switch type */}
      <nav aria-label="Whisper type" className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {WHISPERS.map((w) => (
          <a key={w.id} href={hrefFor(w.id)} aria-current={w.id === type ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-3.5 text-sm font-bold transition active:scale-95 ${w.id === type ? 'bg-ink text-white shadow-soft' : 'bg-white text-ink ring-1 ring-inset ring-line hover:-translate-y-0.5 hover:bg-petal'}`}>
            <span className={`grid size-7 place-items-center rounded-full ${w.id === type ? 'bg-white/15' : 'bg-petal'}`}><Glyph name={w.id} size={20} /></span> {w.label}
          </a>
        ))}
      </nav>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="grid min-w-0 gap-5">
          {/* 1. Who */}
          <section className={card}>
            <Reveal>
            <label htmlFor="w-to" className={h2}><span className={n}>1</span>Who's it for?</label>
            <input id="w-to" value={to} onChange={(e) => rename(e.target.value)} maxLength={80} placeholder="Their name, e.g. Ada" autoComplete="off" className={`${field} mt-4 font-semibold`} />
            <p className="mt-4 text-sm font-bold text-ink">How should it reach them?</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Delivery">
              {usable.map((c) => {
                const m = CHANNEL[c] ?? CHANNEL.Link; const Ico = m.icon;
                return (
                  <button key={c} type="button" role="radio" aria-checked={delivery === c} onClick={() => setDelivery(c)}
                    className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border px-2 text-sm font-bold transition ${delivery === c ? 'border-[#E5007D] bg-[#FFF0F7] text-[#B4005E]' : 'border-line bg-white text-ink'}`}>
                    <Ico className="size-4 shrink-0" aria-hidden /> <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
            {delivery !== 'Link' ? (
              <input value={contact} onChange={(e) => setContact(e.target.value)} type={ch.type} inputMode={ch.type === 'tel' ? 'tel' : ch.type === 'email' ? 'email' : 'text'}
                placeholder={ch.placeholder} aria-label={ch.placeholder} autoComplete="off" className={`${field} mt-3`} />
            ) : (
              <p className="mt-3 rounded-2xl bg-petal px-4 py-3 text-sm text-ink">You'll get a link to send them yourself, on WhatsApp or anywhere.</p>
            )}
            </Reveal>
          </section>

          {/* 2. Message */}
          <section className={card}>
            <Reveal>
            <h2 className={h2}><span className={n}>2</span>Your whisper</h2>
            <p className="mt-1 text-sm text-ink-soft">Pick one to start, then make it yours.</p>
            <div className="mt-4 grid gap-2">
              {def.templates.map((t, i) => (
                <button key={i} type="button" onClick={() => chooseTemplate(i)} aria-pressed={picked === i}
                  className={`rounded-2xl border px-4 py-3 text-left text-[15px] leading-relaxed transition ${picked === i ? 'border-[#E5007D] bg-[#FFF0F7] text-ink' : 'border-line bg-white text-ink-soft'}`}>
                  “{fillName(t, to)}”
                </button>
              ))}
              <button type="button" onClick={() => chooseTemplate('own')} aria-pressed={picked === 'own'}
                className={`rounded-2xl border border-dashed px-4 py-3 text-left text-sm font-bold ${picked === 'own' ? 'border-[#E5007D] bg-[#FFF0F7] text-[#B4005E]' : 'border-line text-ink-soft'}`}>
                <span className="inline-flex items-center gap-1.5"><Plus className="size-4" aria-hidden /> I'll write my own</span>
              </button>
            </div>
            <label htmlFor="w-msg" className="sr-only">Your whisper</label>
            <textarea id="w-msg" value={message} onChange={(e) => { setMessage(e.target.value); setEdited(true); }} rows={4} maxLength={1000}
              placeholder="Say what you've been holding in…" className={`${field} mt-3 resize-y py-3 leading-relaxed`} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {sincere?.map((c) => (
                <span key={c.label} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${c.ok ? 'bg-[#E7F8F0] text-[#0B7A55]' : 'bg-petal text-ink-soft'}`}>
                  {c.ok ? <Check className="size-3.5" aria-hidden /> : '○'} {c.label}
                </span>
              ))}
              <span className="ml-auto text-xs text-ink-soft">{message.length}/1000</span>
            </div>
            {genie && <WhisperGenie type={type} to={to} draft={message} ask={genie} onUse={(t) => { setMessage(t.slice(0, 1000)); setEdited(true); setPicked('own'); }} />}
            </Reveal>
          </section>

          {/* 3. Hints */}
          <section className={card}>
            <Reveal>
            <h2 className={h2}><span className={n}>3</span>Hints for the guessing game</h2>
            <p className="mt-1 text-sm text-ink-soft">They see hint 1 first. A wrong guess unlocks hint 2. Pick up to 2, and never use your name.</p>
            <ol className="mt-4 grid gap-2" aria-label="Your hints">
              {[0, 1].map((i) => (
                <li key={i} className={`flex min-h-[48px] items-center gap-3 rounded-2xl px-4 py-2 text-sm ${hints[i] ? 'bg-[#2A0B1F] text-white' : 'border border-dashed border-line text-ink-soft'}`}>
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold ${hints[i] ? 'bg-white/15' : 'bg-petal text-[#B4005E]'}`}>{i + 1}</span>
                  <span className="min-w-0 flex-1">{hints[i] ?? (i === 0 ? 'Pick a hint below' : 'Optional')}</span>
                  {hints[i] && (
                    <button type="button" onClick={() => toggleHint(hints[i])} aria-label={`Remove hint ${i + 1}`} className="grid size-8 place-items-center rounded-full hover:bg-white/10">
                      <X className="size-4" aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ol>
            <div className="mt-4 grid gap-3">
              {HINT_IDEAS.map((g) => (
                <div key={g.group}>
                  <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">{g.group}</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {g.items.map((h) => {
                      const on = hints.includes(h);
                      return (
                        <button key={h} type="button" onClick={() => toggleHint(h)} aria-pressed={on} disabled={!on && hints.length >= 2}
                          className={`rounded-full px-3 py-2 text-sm font-semibold transition disabled:opacity-40 ${on ? 'bg-[#E5007D] text-white' : 'bg-petal text-ink hover:bg-[#FCE2EF]'}`}>
                          {on && <Check className="-ml-0.5 mr-1 inline size-3.5" aria-hidden />}{h.replace(/\.$/, '')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="flex gap-2">
                <input value={customHint} onChange={(e) => setCustomHint(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }}
                  maxLength={120} placeholder="Or write your own hint" aria-label="Your own hint" disabled={hints.length >= 2} className={`${field} min-w-0 flex-1 disabled:opacity-50`} />
                <button type="button" onClick={addCustom} disabled={hints.length >= 2 || customHint.trim().length < 3} aria-label="Add hint"
                  className="grid size-[52px] shrink-0 place-items-center rounded-2xl bg-ink text-white disabled:opacity-40"><Plus className="size-5" aria-hidden /></button>
              </div>
              {genie && <WhisperGenie type={type} to={to} draft={message} mode="hints" compact ask={genie}
                onUse={(t) => setHints((cur) => (cur.includes(t) || cur.length >= 2 ? cur : [...cur, t.slice(0, 120)]))} />}
            </div>
            </Reveal>
          </section>

          {/* 4. Reveal on yes */}
          <section className={card}>
            <Reveal>
            <label className="flex items-start gap-3">
              <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} className="mt-1 size-5 shrink-0 accent-[#E5007D]" />
              <span>
                <span className="block font-display text-lg font-extrabold text-ink">Show my name if {def.yesIf}</span>
                <span className="mt-0.5 block text-sm text-ink-soft">If they guess you right, they'll see your name anyway. Otherwise you stay a secret.</span>
              </span>
            </label>
            </Reveal>
          </section>

          {/* 5. Optional gift */}
          <section className={card}>
            <Reveal>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={h2}><Gift className="mr-2.5 size-6 text-[#E5007D]" aria-hidden />Add a gift? <span className="ml-1.5 text-sm font-bold text-ink-soft">(optional)</span></h2>
              {currencies.length > 1 && (
                <CurrencyPicker compact value={currency} detected={detectedCurrency} popular={popularCurrencies}
                  currencies={currencies.map((c) => ({ code: c.code, symbol: c.symbol, name: c.name ?? c.code, per_usd: c.per_usd, decimals: c.decimals }))}
                  onChange={(code) => { setCurrency(code); setAmount(0); setCustom(''); }} />
              )}
            </div>
            <p className="mt-1 text-sm text-ink-soft">{def.gift === 'sorry' ? "A gift can't buy forgiveness, but it shows you mean it." : 'A small surprise makes the whisper unforgettable.'}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Gift">
              <button type="button" role="radio" aria-checked={finalAmount === 0} onClick={() => { setAmount(0); setCustom(''); }}
                className={`min-h-[56px] rounded-2xl border-2 px-2 text-sm font-extrabold ${finalAmount === 0 ? 'border-[#E5007D] bg-[#FFF0F7] text-[#B4005E]' : 'border-line bg-white text-ink'}`}>
                Just the whisper<span className="block text-xs font-bold text-ink-soft">Free</span>
              </button>
              {gifts.map((g) => (
                <button key={g} type="button" role="radio" aria-checked={!custom && amount === g} onClick={() => { setAmount(g); setCustom(''); }}
                  className={`min-h-[56px] rounded-2xl border-2 px-2 font-display text-lg font-extrabold ${!custom && amount === g ? 'border-[#E5007D] bg-[#FFF0F7] text-[#B4005E]' : 'border-line bg-white text-ink'}`}>
                  {symbol}{g.toLocaleString()}
                </button>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
              Other amount:
              <span className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-bold text-ink">{symbol}</span>
                <input type="number" inputMode="numeric" min={0} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="0"
                  className="h-11 w-32 rounded-full border border-line bg-white pl-8 pr-3 text-sm font-bold text-ink outline-none focus:border-[#E5007D]" />
              </span>
            </label>
            </Reveal>
          </section>
        </div>

        {/* Preview + send */}
        <aside className="grid gap-4 lg:sticky lg:top-24">
          <p className="text-center text-xs font-bold uppercase tracking-wide text-ink-soft">What {first} will see</p>
          <motion.div key={type} initial={reduceMotion ? false : { opacity: 0, y: 12, rotate: -1.5 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden rounded-[2rem] bg-gradient-plum p-5 text-white shadow-soft">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-extrabold text-[#FFC2DE]"><Glyph name={type} size={16} /> {def.label} Whisper</p>
            <p className="mt-3 font-display text-2xl font-extrabold leading-tight">{fillName(def.heading, to || 'Friend')}</p>
            <blockquote className="mt-3 line-clamp-5 whitespace-pre-line rounded-2xl bg-white/[0.08] p-4 text-[15px] leading-relaxed text-white/90 ring-1 ring-inset ring-white/10">
              {message.trim() || 'Your whisper appears here.'}
            </blockquote>
            <div className="mt-3 rounded-2xl bg-white/[0.06] p-3.5 ring-1 ring-inset ring-white/10">
              <p className="text-xs font-bold text-[#FFD27A]">Guess who? · Hint 1</p>
              <p className="mt-0.5 text-sm text-white/90">{hints[0] ?? 'Your first hint'}</p>
              <div className="mt-2.5 flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-2 text-sm text-white/50"><Lock className="size-3.5" aria-hidden /> Type a name… (2 tries)</div>
            </div>
            {finalAmount > 0 && <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#7EF0C4]"><Gift className="size-4" aria-hidden /> Plus a mystery gift</p>}
          </motion.div>
          <div className="rounded-[1.75rem] border border-line bg-white p-4 shadow-soft">
            {error && <p role="alert" className="mb-3 flex items-start gap-1.5 text-sm font-bold text-[#A12B2B]"><X className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}</p>}
            <button type="button" onClick={send} disabled={busy}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full bg-gradient-primary px-6 text-base font-extrabold text-white shadow-glow transition active:scale-[0.99] disabled:opacity-70">
              {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Sparkles className="size-5" aria-hidden />}
              {!signedIn ? 'Sign in to send' : finalAmount > 0 ? `Continue · ${symbol}${finalAmount.toLocaleString()} gift` : 'Send whisper · free'}
              {!busy && <ArrowRight className="size-5" aria-hidden />}
            </button>
            <p className="mt-2.5 text-center text-xs text-ink-soft">They can ask you to stop at any time. Be kind.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
